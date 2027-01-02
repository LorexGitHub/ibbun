// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Attribution, Button, buttonClass, DictionaryCredit, Furigana, Input, KanaInput, Layout, pillClass, revealTheme, Loading, SessionCount, SessionCountSlot, setTheme, ThemePicker, useSystemModeSync } from "./index.ts";

afterEach(cleanup);

describe("Layout", () => {
  it("frames a screen with what it is given for the bar, the screen and the rail, with no credit under it", () => {
    render(
      <Layout nav={<p>Reviews</p>} aside={<span>N4</span>} dock={<nav aria-label="Main">Today</nav>}>
        <h1>Today</h1>
      </Layout>,
    );
    expect(screen.getByRole("banner").textContent).toBe("ReviewsN4");
    expect(screen.getByRole("main").textContent).toBe("ReviewsN4Today");
    expect(screen.queryByText(/Electronic Dictionary Research/)).toBeNull();
    expect(screen.getByRole("navigation", { name: "Main" }).textContent).toBe("Today");
  });
});

describe("SessionCount", () => {
  it("shows how far the session is in the frame's header when the frame has a place for it", () => {
    render(
      <>
        <header>
          <SessionCountSlot />
        </header>
        <main>
          <SessionCount at={2} of={5} />
        </main>
      </>,
    );
    expect(screen.getByRole("banner").textContent).toBe("2 / 5");
    expect(screen.getByRole("main").textContent).toBe("");
  });

  it("shows where it is rendered when no frame is around it", () => {
    render(
      <main>
        <SessionCount at={1} of={5} />
      </main>,
    );
    expect(screen.getByRole("main").textContent).toBe("1 / 5");
  });
});

describe("Loading", () => {
  it("says it is loading without announcing it, unless the screen asks for that", () => {
    render(<Loading />);
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    cleanup();
    render(<Loading status>Loading your day…</Loading>);
    expect(screen.getByRole("status").textContent).toBe("Loading your day…");
  });
});

describe("ThemePicker", () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  describe("where the browser has view transitions", () => {
    const root = document.documentElement;
    const transition = vi.fn((update: () => void) => update());
    beforeEach(() => {
      transition.mockClear();
      Object.assign(document, { startViewTransition: transition });
    });
    afterEach(() => {
      delete (document as { startViewTransition?: unknown }).startViewTransition;
      root.style.removeProperty("--reveal-x");
      root.style.removeProperty("--reveal-y");
    });

    it("spreads the new look from the middle of what was chosen, changing it inside the transition", () => {
      const from = document.createElement("button");
      from.getBoundingClientRect = () => ({ left: 100, top: 10, width: 40, height: 20 }) as DOMRect;
      revealTheme({ palette: "snow" }, from);
      expect(transition).toHaveBeenCalledTimes(1);
      expect(root.style.getPropertyValue("--reveal-x")).toBe("120px");
      expect(root.style.getPropertyValue("--reveal-y")).toBe("20px");
      expect(root.dataset.palette).toBe("snow");
    });

    it("changes at once, with no spread, when nothing was chosen on screen", () => {
      revealTheme({ palette: "indigo" });
      expect(transition).not.toHaveBeenCalled();
      expect(root.style.getPropertyValue("--reveal-x")).toBe("");
      expect(root.dataset.palette).toBe("indigo");
    });
  });

  it("puts the chosen look and mode on <html> and saves them on the device", () => {
    render(<ThemePicker />);
    fireEvent.click(screen.getByRole("radio", { name: /^Indigo/ }));
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.palette).toBe("indigo");
    expect(document.documentElement.dataset.mode).toBe("dark");
    expect(JSON.parse(localStorage.getItem("ibbun.theme")!)).toEqual({ palette: "indigo", mode: "dark" });
    expect(screen.getByRole("radio", { name: /^Indigo/ }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: /^Tatami/ }).getAttribute("aria-checked")).toBe("false");
  });

  it("draws every swatch in the mode it would show, and checks only the chosen mode", () => {
    const deviceIsDark = (dark: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: dark, addEventListener: () => {}, removeEventListener: () => {} }));
    const { container } = render(<ThemePicker />);
    const modes = () => [...new Set([...container.querySelectorAll<HTMLElement>(".swatch")].map((s) => s.dataset.mode))];
    const pick = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
    deviceIsDark(true);
    pick("Light");
    expect(modes()).toEqual(["light"]);
    expect(screen.getByRole("radio", { name: "Light" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Dark" }).getAttribute("aria-checked")).toBe("false");
    pick("Dark");
    expect(modes()).toEqual(["dark"]);
    pick("Match my device");
    expect(modes()).toEqual(["dark"]);
    deviceIsDark(false);
    pick("Dark");
    pick("Match my device");
    expect(modes()).toEqual(["light"]);
  });

  it("follows the device's light or dark setting when asked to", () => {
    render(<ThemePicker />);
    fireEvent.click(screen.getByRole("radio", { name: "Match my device" }));
    expect(["light", "dark"]).toContain(document.documentElement.dataset.mode);
    expect(JSON.parse(localStorage.getItem("ibbun.theme")!).mode).toBe("system");
  });
});

describe("useSystemModeSync", () => {
  const device = () => {
    const listeners = new Set<() => void>();
    const media = {
      matches: false,
      addEventListener: (_: string, l: () => void) => listeners.add(l),
      removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    };
    vi.stubGlobal("matchMedia", () => media);
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    return { flip: (dark: boolean) => ((media.matches = dark), listeners.forEach((l) => l())), listeners };
  };
  afterEach(() => vi.unstubAllGlobals());

  it("follows the device while the Learner chose Match my device, and lets go on unmount", () => {
    const { flip, listeners } = device();
    setTheme({ palette: "ai", mode: "system" });
    const { unmount } = renderHook(() => useSystemModeSync());
    flip(true);
    expect(document.documentElement.dataset.mode).toBe("dark");
    flip(false);
    expect(document.documentElement.dataset.mode).toBe("light");
    unmount();
    expect(listeners.size).toBe(0);
  });

  it("ignores the device once the Learner picked Light or Dark", () => {
    const { flip } = device();
    setTheme({ palette: "ai", mode: "light" });
    renderHook(() => useSystemModeSync());
    flip(true);
    expect(document.documentElement.dataset.mode).toBe("light");
  });
});

describe("DictionaryCredit", () => {
  it("acknowledges EDRDG in its sample wording and links its licence", () => {
    const { container } = render(<DictionaryCredit />);
    expect(container.textContent).toContain(
      "These files are the property of the Electronic Dictionary Research and Development Group, and are used in conformance with the Group’s licence.",
    );
    expect(screen.getByRole("link", { name: "licence" }).getAttribute("href")).toBe("https://www.edrdg.org/edrdg/licence.html");
  });
});

describe("Attribution", () => {
  it("shows each credit, linked when it has a link", () => {
    render(<Attribution credits={[{ text: "VOICEVOX:ずんだもん" }, { text: "CK", href: "https://tatoeba.org/sentences/show/1" }]} />);
    const line = screen.getByText(/VOICEVOX/);
    expect(line.textContent).toBe("Credit: VOICEVOX:ずんだもん · CK");
    expect(screen.getByRole("link", { name: "CK" }).getAttribute("href")).toBe("https://tatoeba.org/sentences/show/1");
  });

  it("shows nothing when the record needs no inline credit", () => {
    const { container } = render(<Attribution credits={[]} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("Furigana", () => {
  it("sets readings over the segments that have one, in Japanese", () => {
    const { container } = render(<Furigana segments={[{ text: "男", reading: "おとこ" }, { text: "の" }, { text: "人", reading: "ひと" }]} />);
    const span = container.firstElementChild!;
    expect(span.getAttribute("lang")).toBe("ja");
    expect([...span.querySelectorAll("rt")].map((rt) => rt.textContent)).toEqual(["おとこ", "ひと"]);
    expect(span.textContent).toBe("男(おとこ)の人(ひと)");
  });

  it.each([
    ["上げる", "あげる", "上(あ)げる"],
    ["取り上げ", "とりあげ", "取(と)り上(あ)げ"],
    ["お茶", "おちゃ", "お茶(ちゃ)"],
    ["消しゴム", "けしごむ", "消(け)しゴム"],
    ["人々", "ひとびと", "人々(ひとびと)"],
    ["する", "する", "する"],
    ["上げる", "のぼる", "上げる(のぼる)"],
  ])("sets the reading of %s over its kanji only", (text, reading, shown) => {
    const { container } = render(<Furigana segments={[{ text, reading }]} />);
    expect(container.textContent).toBe(shown);
  });

  it("names a button by its word, without the reading in between", () => {
    render(<button><Furigana segments={[{ text: "食べる", reading: "たべる" }]} /></button>);
    expect(screen.getByRole("button", { name: /^食 ?べる$/ })).toBeTruthy();
  });

  it("leaves the readings out when the Learner should read without them", () => {
    const { container } = render(<Furigana readings={false} segments={[{ text: "男", reading: "おとこ" }, { text: "の" }]} />);
    expect(container.querySelector("rt")).toBeNull();
    expect(container.textContent).toBe("男の");
  });
});

describe("KanaInput and Input", () => {
  const type = (input: HTMLInputElement, text: string) => fireEvent.input(input, { target: { value: text } });

  it("turns romaji into hiragana as the Learner types when bound to hiragana", () => {
    const onChange = vi.fn();
    render(<KanaInput aria-label="Reading" ime="hiragana" onChange={(e) => onChange(e.target.value)} />);
    const input = screen.getByLabelText<HTMLInputElement>("Reading");
    type(input, "otoko");
    expect(input.value).toBe("おとこ");
    expect(onChange).toHaveBeenLastCalledWith("おとこ");
    expect(input.getAttribute("lang")).toBe("ja");
  });

  it("turns romaji into katakana when bound to katakana", () => {
    render(<KanaInput aria-label="Reading" ime="katakana" onChange={() => {}} />);
    const input = screen.getByLabelText<HTMLInputElement>("Reading");
    type(input, "dan");
    expect(input.value).toBe("ダn");
    type(input, "dann");
    expect(input.value).toBe("ダン");
  });

  it("converts only the text before the cursor", () => {
    render(<KanaInput aria-label="Reading" ime="hiragana" onChange={() => {}} />);
    const input = screen.getByLabelText<HTMLInputElement>("Reading");
    fireEvent.input(input, { target: { value: "kaとこ", selectionStart: 2, selectionEnd: 2 } });
    expect(input.value).toBe("かとこ");
    expect(input.selectionStart).toBe(1);
  });

  it("keeps the Learner's selection when there is nothing to convert", () => {
    render(<KanaInput aria-label="Reading" ime="hiragana" onChange={() => {}} />);
    const input = screen.getByLabelText<HTMLInputElement>("Reading");
    fireEvent.input(input, { target: { value: "おとこ", selectionStart: 0, selectionEnd: 3 } });
    expect(input.value).toBe("おとこ");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
  });

  it("leaves text a Japanese IME is still composing to the IME", () => {
    render(<KanaInput aria-label="Reading" ime="hiragana" onChange={() => {}} />);
    const input = screen.getByLabelText<HTMLInputElement>("Reading");
    fireEvent.input(input, { target: { value: "ka" }, isComposing: true });
    expect(input.value).toBe("ka");
  });

  it("passes typed text through untouched in a plain input", () => {
    const onChange = vi.fn();
    render(<Input aria-label="Meaning" type="search" onChange={(e) => onChange(e.target.value)} />);
    const input = screen.getByLabelText<HTMLInputElement>("Meaning");
    type(input, "man");
    expect(input.value).toBe("man");
    expect(onChange).toHaveBeenLastCalledWith("man");
    expect(input.getAttribute("type")).toBe("search");
    expect(input.className).toBe("input");
  });
});

describe("card stock and paper", () => {
  it("names the button recipe for each variant and size", () => {
    expect(buttonClass()).toBe("btn");
    expect(buttonClass({ variant: "primary", big: true })).toBe("btn btn--primary btn--big");
    expect(buttonClass({ variant: "loud" })).toBe("btn btn--loud");
  });

  it("renders a button that never submits a form by accident", () => {
    const onClick = vi.fn();
    render(<Button variant="primary" onClick={onClick}>Start reviews</Button>);
    const button = screen.getByRole("button", { name: "Start reviews" });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.className).toBe("btn btn--primary");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("marks the selected pill with ink", () => {
    expect(pillClass(true)).toBe("pill pill--ink");
    expect(pillClass(false)).toBe("pill");
  });
});
