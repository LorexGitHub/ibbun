// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Screen } from "@ibbun/ui";
import { PlacementScreen } from "../web/PlacementScreen.tsx";

vi.mock("@ibbun/ui", async (original) => {
  const ui = await original<typeof import("@ibbun/ui")>();
  return { ...ui, Screen: vi.fn(ui.Screen) };
});

const ID = (n: number) => `00000058-0000-7000-8000-${String(n).padStart(12, "0")}`;
const IS = ID(1);
const TOPIC = ID(2);
const SUBJECT = ID(3);
const point = (id: string, pattern: string, meaning: string, known = false, example: unknown = { text: "わたしは学生です。", target: { start: 6, end: 8 } }) => ({ id, pattern, meaning, example, known });
const list = { level: "N5", items: [point(IS, "〜です", "to be (polite)"), point(TOPIC, "〜は", "topic marker"), point(SUBJECT, "〜が", "subject marker", true)] };

/** Answers a GET with `load` and a POST with `save`: each a status and a JSON body. */
const serve = (load: [number, unknown] = [200, list], save: [number, unknown] = [200, { recorded: 1 }]) => {
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    const [status, body] = init?.method === "POST" ? save : load;
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetch);
  render(<PlacementScreen />);
  return fetch;
};

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const pressed = (name: string | RegExp) => button(name).getAttribute("aria-pressed");
const row = async (pattern: string) => (await screen.findByText(pattern, { selector: ".placement-pattern" })).closest("button")!;
const tray = () => screen.getByLabelText("Ticked").textContent;
const sent = (fetch: ReturnType<typeof serve>) => JSON.parse(fetch.mock.calls.find(([, init]) => init?.method === "POST")![1]!.body as string);

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

describe("the Placement ledger", () => {
  it("opens on N5 with one row per Grammar Point: pattern, meaning and its Example, Known rows pressed and locked", async () => {
    const fetch = serve();
    const ledger = within(await screen.findByRole("list", { name: "N5 Grammar Points" }));
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/placement/N5"]);
    expect([pressed("N5"), pressed("N4")]).toEqual(["true", "false"]);
    expect(screen.queryByRole("group", { name: "Track" })).toBeNull();
    const rows = ledger.getAllByRole("button") as HTMLButtonElement[];
    expect(rows.map((b) => [b.getAttribute("aria-pressed"), b.disabled, b.dataset.known])).toEqual([
      ["false", false, "false"],
      ["false", false, "false"],
      ["true", true, "true"],
    ]);
    expect(rows[0]!.textContent).toBe("〜ですto be (polite)わたしは学生です。");
  });

  it("underlines the part of the Example that shows the point, and copes with a point that has no Example", async () => {
    serve([200, { level: "N5", items: [point(IS, "〜です", "to be (polite)"), point(TOPIC, "〜は", "topic marker", false, null)] }]);
    expect((await row("〜です")).querySelector("u")!.textContent).toBe("です");
    expect((await row("〜は")).textContent).toBe("〜はtopic marker");
  });

  it("ticks a row on a tap, drops it into the tray, and lets it go on a second tap", async () => {
    serve();
    const is = await row("〜です");
    expect(tray()).toBe("Nothing ticked yet");
    fireEvent.click(is);
    expect(is.getAttribute("aria-pressed")).toBe("true");
    expect(tray()).toBe("〜です");
    expect(button("Mark as Known").disabled).toBe(false);
    fireEvent.click(await row("〜は"));
    expect(tray()).toBe("〜です · 〜は");
    fireEvent.click(is);
    expect(tray()).toBe("〜は");
  });

  it("shows the number ticked on the surface", async () => {
    serve();
    fireEvent.click(await row("〜です"));
    expect(document.querySelector(".tide-dry .placement-count")!.textContent).toBe("1");
  });
});

describe("the whole level at once", () => {
  it("ticks every point that is not Known, and lets them all go on a second press", async () => {
    const fetch = serve();
    await row("〜です");
    expect(pressed("I know all of these")).toBe("false");
    press("I know all of these");
    expect(pressed("I know all of these")).toBe("true");
    expect(tray()).toBe("〜です · 〜は");
    press("Mark as Known");
    await screen.findByRole("status");
    expect(sent(fetch)).toEqual({ studyItemIds: [IS, TOPIC] });
    press("I know all of these");
    press("I know all of these");
    expect(tray()).toBe("Nothing ticked yet");
  });

  it("finishes a level that was partly ticked", async () => {
    serve();
    fireEvent.click(await row("〜は"));
    expect(pressed("I know all of these")).toBe("false");
    press("I know all of these");
    expect(tray()).toBe("〜です · 〜は");
  });

  it("has nothing to offer once the whole level is Known", async () => {
    serve([200, { level: "N5", items: [list.items[2]] }]);
    await row("〜が");
    expect(button("I know all of these").disabled).toBe(true);
  });
});

describe("the Placement level", () => {
  const open = (address: string) => {
    history.replaceState(null, "", address);
    return serve([200, { level: "N5", items: [] }]);
  };

  it("loads the level a button picks", async () => {
    const fetch = open("/placement");
    fireEvent.click(await screen.findByRole("button", { name: "N3" }));
    await screen.findByRole("button", { name: "N3", pressed: true });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/placement/N5", "/api/placement/N3"]);
  });

  it("is the one the Level filter names, without level buttons of its own", async () => {
    const fetch = open("/placement?level=n2");
    await screen.findByText("No N2 Grammar Points yet.");
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/placement/N2"]);
    expect(screen.queryByRole("group", { name: "JLPT Level" })).toBeNull();
  });

  it("drops what was ticked and the message when the level changes", async () => {
    serve([200, list], [500, {}]);
    fireEvent.click(await row("〜です"));
    press("Mark as Known");
    await screen.findByRole("status");
    press("N4");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Loading N4…")).toBeTruthy();
    await row("〜です");
    expect(tray()).toBe("Nothing ticked yet");
  });
});

describe("marking as Known", () => {
  it("sends what was ticked, says how many became Known, and loads the level again with nothing ticked", async () => {
    const fetch = serve();
    fireEvent.click(await row("〜です"));
    press("Mark as Known");
    expect((await screen.findByRole("status")).textContent).toBe("1 marked as Known.");
    expect(tray()).toBe("Nothing ticked yet");
    const [url, init] = fetch.mock.calls[1]!;
    expect(url).toBe("/api/placement/N5");
    expect(init).toMatchObject({ method: "POST", headers: { "content-type": "application/json" } });
    expect(sent(fetch)).toEqual({ studyItemIds: [IS] });
    expect(fetch.mock.calls.map(([asked]) => asked)).toEqual(["/api/placement/N5", "/api/placement/N5", "/api/placement/N5"]);
  });

  it("marks on Enter, and shows the key on the button", async () => {
    const fetch = serve();
    fireEvent.click(await row("〜です"));
    expect(button("Mark as Known").querySelector("kbd")?.textContent).toBe("↵");
    fireEvent.keyDown(document.body, { key: "Enter" });
    await screen.findByRole("status");
    expect(sent(fetch)).toEqual({ studyItemIds: [IS] });
  });

  it("does nothing on Enter while nothing is ticked", async () => {
    const fetch = serve();
    await row("〜です");
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps what was ticked and says so when it could not be saved", async () => {
    const fetch = serve([200, list], [500, {}]);
    fireEvent.click(await row("〜です"));
    press("Mark as Known");
    expect((await screen.findByRole("status")).textContent).toBe("Placement could not save your ticks.");
    expect(tray()).toBe("〜です");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("asks a logged-out Learner to log in", async () => {
    serve([401, {}]);
    expect((await screen.findByRole("status")).textContent).toBe("Log in to use Placement.");
  });

  it("says when a level could not load for any other reason", async () => {
    serve([500, {}]);
    expect((await screen.findByRole("status")).textContent).toBe("Placement could not load this level.");
  });

  it("shows Saving… and holds the button until the answer comes", async () => {
    let finish!: (r: Response) => void;
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => (init?.method === "POST" ? new Promise<Response>((r) => (finish = r)) : Promise.resolve(new Response(JSON.stringify(list))))));
    render(<PlacementScreen />);
    fireEvent.click(await row("〜です"));
    press("Mark as Known");
    expect(button("Saving…").disabled).toBe(true);
    finish(new Response(JSON.stringify({ recorded: 1 }), { status: 200 }));
    await screen.findByRole("status");
    expect(button("Mark as Known").disabled).toBe(true);
  });
});

describe("responses that arrive late", () => {
  const reply = (level: string, items: unknown[]) => new Response(JSON.stringify({ level, items }), { status: 200 });
  const hold = () => {
    const waiting: Record<string, (r: Response) => void> = {};
    vi.stubGlobal("fetch", vi.fn((url: string) => new Promise<Response>((resolve) => (waiting[url.split("/").pop()!] = resolve))));
    history.replaceState(null, "", "/placement");
    render(<PlacementScreen />);
    return waiting;
  };

  it("never shows another level's ledger when the responses resolve out of order", async () => {
    const waiting = hold();
    press("N3");
    waiting.N3!(reply("N3", [point(ID(9), "〜たい", "want to")]));
    await row("〜たい");
    press("N5");
    waiting.N5!(reply("N5", [list.items[1]]));
    await row("〜は");
    expect(screen.queryByText("〜たい", { selector: ".placement-pattern" })).toBeNull();
    expect(screen.getByRole("list", { name: "N5 Grammar Points" })).toBeTruthy();
  });

  it("drops the ledger of a level the Learner has left while it loads", async () => {
    const waiting = hold();
    press("N3");
    waiting.N3!(reply("N3", [point(ID(9), "〜たい", "want to")]));
    await row("〜たい");
    press("N5");
    press("N3");
    waiting.N5!(reply("N5", [list.items[1]]));
    await Promise.resolve();
    expect(screen.queryByText("〜は", { selector: ".placement-pattern" })).toBeNull();
  });
});

describe("the ledger's marks", () => {
  const tick = (el: HTMLElement) => el.querySelector(".placement-tick")!.textContent;
  const rise = () => (vi.mocked(Screen).mock.calls.at(-1)![0].water as { at: number }).at;

  it("ticks a Known row without a tap, and an open row only once it is ticked", async () => {
    serve();
    const is = await row("〜です");
    expect([tick(is), tick(await row("〜が"))]).toEqual(["", "✓"]);
    fireEvent.click(is);
    expect(tick(is)).toBe("✓");
  });

  it("marks the level in view as the ink pill and the others as plain", async () => {
    serve();
    await row("〜です");
    expect([button("N5").className, button("N4").className]).toEqual(["pill pill--ink", "pill"]);
  });

  it("counts the toggle as pressed when the one open point is ticked, and not pressed when none is open", async () => {
    serve([200, { level: "N5", items: [list.items[0]!] }]);
    fireEvent.click(await row("〜です"));
    expect(pressed("I know all of these")).toBe("true");
    cleanup();
    serve([200, { level: "N5", items: [list.items[2]] }]);
    await row("〜が");
    expect(pressed("I know all of these")).toBe("false");
  });

  it("raises the water by the share of open points that are ticked, and not at all when none is open", async () => {
    serve();
    const is = await row("〜です");
    expect(rise()).toBe(0);
    fireEvent.click(is);
    expect(rise()).toBe(0.5);
    fireEvent.click(await row("〜は"));
    expect(rise()).toBe(1);
    cleanup();
    serve([200, { level: "N5", items: [list.items[2]] }]);
    await row("〜が");
    expect(rise()).toBe(0);
  });
});
