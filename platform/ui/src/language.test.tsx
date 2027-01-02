// why: @vitest-environment happy-dom renders React
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyLanguage, language, LanguageSwitch, parseLanguage, Rail, setLanguage, useLanguage, words } from "./index.ts";

const saved = new Map<string, string>();
const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };

beforeEach(() => void vi.stubGlobal("localStorage", storage));
afterEach(() => {
  cleanup();
  setLanguage("en");
  saved.clear();
  vi.unstubAllGlobals();
});

const { t, rich, message } = words({ Done: "終わる", "{n} of {of}": "{of}のうち{n}", "It was {pattern}.": "正解は{pattern}。" });

describe("words", () => {
  it("says the English as it is written", () => {
    expect(t("Done")).toBe("Done");
    expect(t("{n} of {of}", { n: 0, of: 5 })).toBe("0 of 5");
  });

  it("says the Japanese, with each value in its own place", () => {
    setLanguage("ja");
    expect(t("Done")).toBe("終わる");
    expect(t("{n} of {of}", { n: 0, of: 5 })).toBe("5のうち0");
  });

  it("does not fill a hole that a value brings in", () => {
    expect(t("{n} of {of}", { n: "{of}", of: 5 })).toBe("{of} of 5");
  });

  it("puts elements into a sentence", () => {
    setLanguage("ja");
    render(<p>{rich("It was {pattern}.", { pattern: <b>ながら</b> })}</p>);
    expect(screen.getByText("ながら").parentElement!.textContent).toBe("正解はながら。");
  });

  it("translates a known message and leaves an unknown one as it came", () => {
    setLanguage("ja");
    expect(message("Done")).toBe("終わる");
    expect(message("Bad Gateway")).toBe("Bad Gateway");
  });
});

describe("the chosen language", () => {
  it("is refused when it is not one of the two", () => {
    expect(parseLanguage("ja")).toBe("ja");
    expect(() => parseLanguage("de")).toThrow("Saved language is not a language");
  });

  it("is remembered and marked on the page", () => {
    setLanguage("ja");
    expect(saved.get("ibbun.language")).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
  });

  it("is read again when the page loads", async () => {
    saved.set("ibbun.language", "ja");
    vi.resetModules();
    const fresh = await import("./language.ts");
    expect(fresh.language()).toBe("ja");
  });

  it("is English when what was saved is broken", async () => {
    saved.set("ibbun.language", "xx");
    vi.resetModules();
    const fresh = await import("./language.ts");
    expect(fresh.language()).toBe("en");
  });

  it("still changes when the browser refuses to save", () => {
    vi.stubGlobal("localStorage", {
      ...storage,
      setItem: () => {
        throw new Error("full");
      },
    });
    setLanguage("ja");
    expect(language()).toBe("ja");
  });

  it("reaches the page on applyLanguage", () => {
    document.documentElement.lang = "";
    applyLanguage();
    expect(document.documentElement.lang).toBe("en");
  });
});

describe("the language switch", () => {
  const Said = () => <p>{useLanguage()}</p>;

  it("turns the app to Japanese and back", () => {
    render(<><LanguageSwitch /><Said /></>);
    const flip = screen.getByRole("switch", { name: "日本語" });
    expect(flip.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(flip);
    expect(screen.getByText("ja")).toBeTruthy();
    expect(flip.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(flip);
    expect(screen.getByText("en")).toBeTruthy();
  });
});

describe("the rail", () => {
  it("does not say a Japanese name twice", () => {
    render(<Rail places={[{ href: "/", ja: "今日", name: "今日", count: 2 }]} foot={<i>foot</i>} />);
    act(() => setLanguage("ja"));
    expect(screen.getAllByText("今日")).toHaveLength(1);
    expect(screen.getByText("foot")).toBeTruthy();
  });
});
