/* why: renders React, which needs a DOM. @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLanguage } from "@ibbun/ui";
import placement from "../register.ts";
import { PlacementScreen } from "../web/PlacementScreen.tsx";

const ID = (n: number) => `00000058-0000-7000-8000-${String(n).padStart(12, "0")}`;
const IS = ID(1);
const TOPIC = ID(2);
const SUBJECT = ID(3);
const point = (id: string, pattern: string, meaning: string, known = false) => ({ id, label: `〜${pattern}`, pattern, meaning, known });
const list = { level: "N5", items: [point(IS, "です", "to be (polite)"), point(TOPIC, "は", "topic marker"), point(SUBJECT, "が", "subject marker", true)] };

const Where = () => {
  const { pathname, search } = useLocation();
  return <i aria-label="where">{pathname + search}</i>;
};

const start = () =>
  render(
    <MemoryRouter initialEntries={["/placement"]}>
      <Routes>
        <Route path="/placement" element={<PlacementScreen />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

type Answer = [number, unknown];
const serve = (load: Answer = [200, list], save: Answer = [200, { recorded: 1 }]) => {
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    const [status, body] = init?.method === "POST" ? save : load;
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetch);
  start();
  return fetch;
};

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const press = (name: string | RegExp) => fireEvent.click(button(name));
const pressed = (name: string | RegExp) => button(name).getAttribute("aria-pressed");
const card = async (label: string) => (await screen.findByText(label)).closest("button")!;
const pick = async (label: string) => fireEvent.click(await card(label));
const count = () => screen.getByRole("status").textContent;
const tray = () => [...document.querySelectorAll(".placement-tray > span")].map((one) => one.textContent);
const where = () => screen.getByLabelText("where").textContent;
const sent = (fetch: ReturnType<typeof serve>) => JSON.parse(fetch.mock.calls.find(([, init]) => init?.method === "POST")![1]!.body as string);
const asked = (fetch: ReturnType<typeof serve>) => fetch.mock.calls.map(([url]) => url);

const animate = vi.fn((..._: unknown[]) => ({ finished: Promise.resolve() }));
const motion = (reduced: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("reduced-motion") }));
const place = (box: DOMRect) => vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(box);

beforeEach(() => {
  motion(false);
  animate.mockClear();
  Element.prototype.animate = animate as never;
  place(new DOMRect(100, 200, 92, 128));
});
afterEach(() => {
  cleanup();
  setLanguage("en");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
  history.replaceState(null, "", "/");
});

describe("the Placement shelf", () => {
  it("is a karuta place, not a session", () => {
    expect(placement.nav).toMatchObject({ path: "/placement" });
    expect(placement.nav!.session).toBeUndefined();
  });

  it("opens on N5 with a card for each Grammar Point that is not Known, none chosen", async () => {
    const fetch = serve();
    expect(screen.getByText("Loading N5…")).toBeTruthy();
    const shelf = within(await screen.findByRole("list", { name: "N5 cards" }));
    expect(asked(fetch)).toEqual(["/api/placement/N5"]);
    expect([pressed("N5"), pressed("N4")]).toEqual(["true", "false"]);
    const cards = shelf.getAllByRole("button");
    expect(cards.map((c) => [c.querySelector(".grab-card")!.textContent, c.querySelector("small")!.textContent, c.getAttribute("aria-pressed")])).toEqual([
      ["です", "to be (polite)", "false"],
      ["は", "topic marker", "false"],
    ]);
    expect(button("〜です to be (polite)")).toBe(cards[0]);
    expect(screen.getByRole("link", { name: "Back to your cards" }).getAttribute("href")).toBe("/browse");
  });

  it("chooses a card on a tap, lays it in the tray, and lets it go on a second tap", async () => {
    serve();
    const is = await card("〜です");
    expect([count(), document.querySelector(".placement-tray")]).toEqual(["Nothing chosen yet", null]);
    expect(button("Mark as Known").disabled).toBe(true);
    fireEvent.click(is);
    expect(is.getAttribute("aria-pressed")).toBe("true");
    expect([count(), tray()]).toEqual(["1 chosen", ["です"]]);
    expect(button("Mark as Known").disabled).toBe(false);
    await pick("〜は");
    expect([count(), tray()]).toEqual(["2 chosen", ["です", "は"]]);
    fireEvent.click(is);
    expect([count(), tray()]).toEqual(["1 chosen", ["は"]]);
  });

  it("keeps the last eight chosen cards in the tray", async () => {
    serve([200, { level: "N5", items: [..."あいうえおかきくけ"].map((c, n) => point(ID(20 + n), c, "a kana")) }]);
    await card("〜あ");
    press("I know all of these");
    expect([count(), tray().join("")]).toEqual(["9 chosen", "いうえおかきくけ"]);
  });
});

describe("the whole level at once", () => {
  it("chooses every card on the shelf, and lets them all go on a second press", async () => {
    const fetch = serve();
    await card("〜です");
    expect(pressed("I know all of these")).toBe("false");
    press("I know all of these");
    expect(pressed("I know all of these")).toBe("true");
    press("I know all of these");
    expect(count()).toBe("Nothing chosen yet");
    press("I know all of these");
    press("Mark as Known");
    await vi.waitFor(() => expect(sent(fetch)).toEqual({ studyItemIds: [IS, TOPIC] }));
  });

  it("finishes a level that was partly chosen", async () => {
    serve();
    await pick("〜は");
    expect(pressed("I know all of these")).toBe("false");
    press("I know all of these");
    expect(count()).toBe("2 chosen");
  });

  it("is offered for a single card", async () => {
    serve([200, { level: "N5", items: [list.items[0]] }]);
    await card("〜です");
    press("I know all of these");
    expect(count()).toBe("1 chosen");
  });

  it("says so, and offers nothing to choose, once the whole level is Known", async () => {
    serve([200, { level: "N5", items: [list.items[2]] }]);
    expect(await screen.findByText("Every N5 card is already in your box.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "I know all of these" })).toBeNull();
  });
});

describe("the Placement level", () => {
  const empty: Answer = [200, { level: "N5", items: [] }];

  it("loads the level a button picks", async () => {
    const fetch = serve(empty);
    press("N3");
    expect(await screen.findByText("No N3 cards yet.")).toBeTruthy();
    expect(pressed("N3")).toBe("true");
    expect(asked(fetch)).toEqual(["/api/placement/N5", "/api/placement/N3"]);
  });

  it("starts at the one in the address, and still lets the Learner pick another", async () => {
    history.replaceState(null, "", "/placement?level=n2");
    const fetch = serve(empty);
    expect(await screen.findByText("No N2 cards yet.")).toBeTruthy();
    press("N1");
    expect(await screen.findByText("No N1 cards yet.")).toBeTruthy();
    expect(asked(fetch)).toEqual(["/api/placement/N2", "/api/placement/N1"]);
  });

  it("follows the address when it names another level", async () => {
    history.replaceState(null, "", "/placement?level=n2");
    serve(empty);
    await screen.findByText("No N2 cards yet.");
    act(() => {
      history.replaceState(null, "", "/placement?level=n4");
      window.dispatchEvent(new Event("popstate"));
    });
    expect(await screen.findByText("No N4 cards yet.")).toBeTruthy();
  });

  it("drops what was chosen and the message when the level changes", async () => {
    serve([200, list], [500, {}]);
    await pick("〜です");
    press("Mark as Known");
    await screen.findByText("Not saved. Try again.");
    press("N4");
    expect(screen.getByText("Loading N4…")).toBeTruthy();
    expect(count()).toBe("Nothing chosen yet");
    await card("〜です");
    expect(count()).toBe("Nothing chosen yet");
  });
});

describe("marking as Known", () => {
  it("sends what was chosen and leads to the box at that level, where the cards now are", async () => {
    history.replaceState(null, "", "/placement?level=n4");
    const fetch = serve();
    await pick("〜です");
    press("Mark as Known");
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n4"));
    const [url, init] = fetch.mock.calls[1]!;
    expect(url).toBe("/api/placement/N4");
    expect(init).toMatchObject({ method: "POST", headers: { "content-type": "application/json" } });
    expect(sent(fetch)).toEqual({ studyItemIds: [IS] });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("marks on Enter, and shows the key on the button", async () => {
    const fetch = serve();
    await pick("〜です");
    expect(button("Mark as Known").querySelector("kbd")?.textContent).toBe("↵");
    fireEvent.keyDown(document.body, { key: "Enter" });
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n5"));
    expect(sent(fetch)).toEqual({ studyItemIds: [IS] });
  });

  it("does nothing on Enter while nothing is chosen", async () => {
    const fetch = serve();
    await card("〜です");
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Answer]>([
    ["the server refuses it", [500, {}]],
    ["the answer is not one the contract knows", [200, { recorded: "one" }]],
  ])("keeps what was chosen and says so when %s", async (_, save) => {
    serve([200, list], save);
    await pick("〜です");
    press("Mark as Known");
    await screen.findByText("Not saved. Try again.");
    expect([where(), tray(), button("Mark as Known").disabled]).toEqual(["/placement", ["です"], false]);
    await pick("〜は");
    expect(count()).toBe("2 chosen");
  });

  it("says a refused save in Japanese", async () => {
    setLanguage("ja");
    serve([200, list], [500, {}]);
    await pick("〜です");
    press("習得済みにする");
    expect(await screen.findByText("保存できませんでした。もう一度試してください。")).toBeTruthy();
  });

  it("says so when the request never arrives", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST" ? Promise.reject(new Error("offline")) : Response.json(list))));
    start();
    await pick("〜です");
    press("Mark as Known");
    expect(await screen.findByText("Not saved. Try again.")).toBeTruthy();
  });

  const heldSave = () => {
    let finish!: (r: Response) => void;
    vi.stubGlobal("fetch", vi.fn((_url: string, init?: RequestInit) => (init?.method === "POST" ? new Promise<Response>((r) => (finish = r)) : Promise.resolve(Response.json(list)))));
    start();
    return () => act(async () => finish(Response.json({ recorded: 1 })));
  };

  it("shows Saving… and holds the button until the answer comes", async () => {
    const finish = heldSave();
    await pick("〜です");
    press("Mark as Known");
    expect([button("Saving…").disabled, button("Saving…").getAttribute("aria-busy")]).toEqual([true, "true"]);
    await finish();
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n5"));
  });

  it("leaves a Learner alone who has gone to another level by the time it is saved", async () => {
    const finish = heldSave();
    await pick("〜です");
    press("Mark as Known");
    press("N4");
    await finish();
    await card("〜です");
    expect([where(), pressed("N4"), count()]).toEqual(["/placement", "true", "Nothing chosen yet"]);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it("leaves a Learner alone who has gone to another level while the cards go", async () => {
    let gone!: () => void;
    animate.mockReturnValue({ finished: new Promise<void>((r) => (gone = r)) });
    serve();
    await pick("〜です");
    press("Mark as Known");
    await vi.waitFor(() => expect(animate).toHaveBeenCalledTimes(2));
    press("N4");
    await act(async () => gone());
    expect(where()).toBe("/placement");
    animate.mockReturnValue({ finished: Promise.resolve() });
  });
});

describe("a level that can't be shown", () => {
  const told = async () => (await screen.findByRole("alert")).textContent;

  it("asks a logged-out Learner to log in", async () => {
    serve([401, {}]);
    expect(await told()).toBe("Log in to use Placement.");
  });

  it.each<[string, Answer]>([["the server fails", [500, {}]], ["the answer has a key the contract does not know", [200, { ...list, extra: 1 }]]])("says so when %s", async (_, load) => {
    serve(load);
    expect(await told()).toBe("Placement could not load this level.");
  });

  it("says so when the request never arrives", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    start();
    expect(await told()).toBe("Placement could not load this level.");
  });
});

describe("responses that arrive late", () => {
  it("never show a level the Learner has left", async () => {
    const waiting: ((r: Response) => void)[] = [];
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => waiting.push(resolve))));
    start();
    press("N3");
    press("N5");
    press("N3");
    const reply = (at: number, items: unknown[]) => act(async () => waiting[at]!(Response.json({ level: "N3", items })));
    await reply(3, [point(ID(9), "たい", "want to")]);
    await card("〜たい");
    await reply(2, [list.items[1]]);
    await reply(1, [list.items[0]]);
    expect(screen.queryByText("〜は")).toBeNull();
    expect(screen.queryByText("〜です")).toBeNull();
    expect(screen.getByText("〜たい")).toBeTruthy();
  });
});

describe("the cards' motion", () => {
  const frames = (call: number) => animate.mock.calls[call]!;

  it("flies the chosen card from the shelf into the tray, and only that one", async () => {
    serve();
    const is = await card("〜です");
    place(new DOMRect(10, 100, 92, 128));
    vi.spyOn(is.querySelector(".pick-card")!, "getBoundingClientRect").mockReturnValue(new DOMRect(300, 50, 184, 256));
    fireEvent.click(is);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(frames(0)).toEqual([
      [
        { transform: "translate(336px, 14px) scale(2)" },
        { offset: 0.32, transform: "translate(295.68px, -26px) scale(1.78)" },
        { transform: "none" },
      ],
      { duration: 620, easing: "cubic-bezier(0.22, 0.9, 0.24, 1)" },
    ]);
    fireEvent.click(is);
    press("I know all of these");
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it("does not fly a card the tray does not show", async () => {
    serve();
    place(new DOMRect(0, 0, 0, 0));
    await pick("〜です");
    expect(animate).not.toHaveBeenCalled();
  });

  it("sweeps the chosen cards off the shelf one after another before it leaves, those in sight only", async () => {
    serve();
    await card("〜です");
    press("I know all of these");
    press("Mark as Known");
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n5"));
    expect(animate.mock.calls).toEqual(
      [0, 30].map((delay) => [
        { opacity: [1, 0], transform: ["none", "translateY(-60px) rotate(6deg)"] },
        { duration: 300, delay, easing: "cubic-bezier(0.22, 0.9, 0.24, 1)", fill: "both" },
      ]),
    );
  });

  it.each([
    ["above", new DOMRect(0, -128, 92, 128)],
    ["below", new DOMRect(0, innerHeight, 92, 128)],
  ])("sweeps nothing that is %s the window", async (_, box) => {
    serve();
    await card("〜です");
    press("I know all of these");
    place(box);
    press("Mark as Known");
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n5"));
    expect(animate).not.toHaveBeenCalled();
  });

  it("sweeps a card of which one line is still in sight", async () => {
    serve();
    await card("〜です");
    press("I know all of these");
    place(new DOMRect(0, -127, 92, 128));
    press("Mark as Known");
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n5"));
    expect(animate).toHaveBeenCalledTimes(2);
  });

  it("starts the fifteenth card and those after it together", async () => {
    serve([200, { level: "N5", items: Array.from({ length: 17 }, (_, n) => point(ID(20 + n), "た", `past ${n}`)) }]);
    await screen.findByText("past 0");
    press("I know all of these");
    press("Mark as Known");
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n5"));
    expect(animate.mock.calls.map(([, o]) => (o as { delay: number }).delay).slice(-4)).toEqual([390, 420, 420, 420]);
  });

  it("moves nothing under reduced motion", async () => {
    motion(true);
    serve();
    await pick("〜です");
    press("Mark as Known");
    await vi.waitFor(() => expect(where()).toBe("/browse?level=n5"));
    expect(animate).not.toHaveBeenCalled();
  });
});
