// why: @vitest-environment happy-dom, because the screens render into a DOM
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CramItem } from "../contract.ts";
import { askedFor, hand, handedIn } from "./choice.ts";
import type { CramClient } from "./client.ts";
import { pathToTray } from "./flight.ts";
import { queryFor } from "./Picker.tsx";
import { fakeClient, ID_A, ID_B, KAWA, openCram, YAMA } from "./testing.tsx";

type Flight = { card: Element; frames: Keyframe[]; options: KeyframeAnimationOptions };
let flights: Flight[];
const motion = (reduced: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: reduced }));

beforeEach(() => {
  flights = [];
  motion(false);
  Element.prototype.animate = vi.fn(function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    flights.push({ card: this, frames, options });
    return {} as Animation;
  }) as unknown as Element["animate"];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
  window.history.replaceState({}, "", "/");
});

const card = (name: RegExp) => screen.findByRole("button", { name });
const pick = async (name: RegExp) => fireEvent.click(await card(name));
const pressed = async (name: RegExp) => (await card(name)).getAttribute("aria-pressed");
const button = (name: RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const chosen = () => screen.getByRole("status").textContent;
const tray = () => [...document.querySelectorAll(".cram-tray .grab-card")].map((c) => c.textContent);
const searchFor = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value } });
const level = (name: string) => within(screen.getByRole("group", { name: "JLPT Level" })).getByRole("button", { name });

describe("the shelf", () => {
  it("lays the level's cards with their meaning, N5 first", async () => {
    const client = fakeClient();
    openCram(client);
    const cards = within(await screen.findByRole("list", { name: "Cards to choose" })).getAllByRole("button");
    expect(cards.map((c) => c.textContent)).toEqual(["山〜山 mountain", "川〜川 river"]);
    expect(client.items).toHaveBeenCalledWith({ level: "N5", mastery: undefined });
    expect(level("N5").getAttribute("aria-pressed")).toBe("true");
    expect(level("N4").getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("link", { name: "Back to your cards" }).getAttribute("href")).toBe("/browse");
  });

  it("prints the meaning in short, keeps the whole of it at hand, and prints none where there is none", async () => {
    const meaning = "Used to express 'anyone' or 'everyone'.";
    openCram(fakeClient({ items: async () => ({ ok: true, data: [{ ...YAMA, meaning }, { ...KAWA, meaning: null }] }) }));
    const [short, none] = [await card(/山/), await card(/川/)].map((one) => one.querySelector("small"));
    expect([short!.textContent, short!.title]).toEqual(["anyone, everyone", meaning]);
    expect(none).toBeNull();
  });

  it("deals the cards one after another, and those far down together", async () => {
    const many = Array.from({ length: 20 }, (_, n): CramItem => ({ ...YAMA, id: `${ID_A.slice(0, -2)}${n + 10}` as typeof ID_A }));
    openCram(fakeClient({ items: async () => ({ ok: true, data: many }) }));
    const delays = within(await screen.findByRole("list", { name: "Cards to choose" })).getAllByRole("listitem").map((li) => li.style.animationDelay);
    expect([delays[0], delays[1], delays[14], delays[19]]).toEqual(["80ms", "106ms", "444ms", "444ms"]);
  });

  it("starts at the level in the address and follows it", async () => {
    window.history.replaceState({}, "", "/cram?level=n3");
    const client = fakeClient();
    openCram(client);
    await waitFor(() => expect(client.items).toHaveBeenLastCalledWith({ level: "N3", mastery: undefined }));
    act(() => {
      window.history.pushState({}, "", "/cram?level=n2");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await waitFor(() => expect(client.items).toHaveBeenLastCalledWith({ level: "N2", mastery: undefined }));
  });

  it("changes with the level and the Mastery", async () => {
    const client = fakeClient();
    openCram(client);
    await card(/山/);
    fireEvent.click(level("N3"));
    fireEvent.change(screen.getByLabelText("Mastery"), { target: { value: "relearning" } });
    await waitFor(() => expect(client.items).toHaveBeenLastCalledWith({ level: "N3", mastery: "relearning" }));
  });

  it("searches every level while the Learner types, and takes the levels away meanwhile", async () => {
    const client = fakeClient();
    openCram(client);
    await card(/山/);
    searchFor(" mountain ");
    await waitFor(() => expect(client.items).toHaveBeenLastCalledWith({ q: "mountain", mastery: undefined }));
    expect(screen.queryByRole("group", { name: "JLPT Level" })).toBeNull();
    searchFor(" ");
    await waitFor(() => expect(client.items).toHaveBeenLastCalledWith({ level: "N5", mastery: undefined }));
    expect(level("N5")).toBeTruthy();
  });

  it("shows the cards that were asked for last, whichever answer comes first", async () => {
    let answerN5 = (_: { ok: true; data: CramItem[] }) => {};
    const items = vi.fn<CramClient["items"]>(async () => ({ ok: true, data: [KAWA] }));
    items.mockImplementationOnce(() => new Promise((resolve) => (answerN5 = resolve)));
    openCram(fakeClient({ items }));
    expect(screen.getByText("Loading…")).toBeTruthy();
    fireEvent.click(level("N4"));
    await card(/川/);
    expect(screen.queryByText("Loading…")).toBeNull();
    await act(async () => answerN5({ ok: true, data: [YAMA] }));
    expect(screen.queryByRole("button", { name: /山/ })).toBeNull();
  });

  it("says why it is empty", async () => {
    openCram(fakeClient({ items: async () => ({ ok: true, data: [] }) }));
    expect(await screen.findByText("No cards at N5 yet.")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Cards to choose" })).toBeNull();
    expect(button(/Choose all/).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Mastery"), { target: { value: "young" } });
    expect(await screen.findByText("No Young cards at N5.")).toBeTruthy();
    searchFor(" zz ");
    expect(await screen.findByText("No card matches “zz”.")).toBeTruthy();
  });

  it("says why it could not load, until a list arrives", async () => {
    const items = vi.fn<CramClient["items"]>(async () => ({ ok: true, data: [YAMA] }));
    items.mockResolvedValueOnce({ ok: false, status: 500, message: "try again" });
    openCram(fakeClient({ items }));
    expect((await screen.findByRole("alert")).textContent).toBe("try again");
    expect(screen.queryByText("Loading…")).toBeNull();
    expect(button(/Choose all/).disabled).toBe(true);
    fireEvent.click(level("N4"));
    await card(/山/);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("choosing", () => {
  it("lifts a card into the panel, and puts it back when it is pressed again", async () => {
    openCram();
    expect(await pressed(/山/)).toBe("false");
    expect(chosen()).toBe("Nothing chosen yet");
    expect(document.querySelector(".cram-tray")).toBeNull();
    expect(button(/Practise/).disabled).toBe(true);
    await pick(/山/);
    expect(await pressed(/山/)).toBe("true");
    expect(await pressed(/川/)).toBe("false");
    expect(chosen()).toBe("1 chosen");
    expect(tray()).toEqual(["山"]);
    expect(button(/Practise/).disabled).toBe(false);
    await pick(/山/);
    expect(await pressed(/山/)).toBe("false");
    expect(chosen()).toBe("Nothing chosen yet");
  });

  it("keeps what is chosen while other cards are looked up", async () => {
    const items = vi.fn<CramClient["items"]>(async (query) => ({ ok: true, data: query.q ? [KAWA] : [YAMA] }));
    openCram(fakeClient({ items }));
    await pick(/山/);
    searchFor("river");
    await pick(/川/);
    expect(screen.queryByRole("button", { name: /山/ })).toBeNull();
    expect(tray()).toEqual(["山", "川"]);
  });

  it("takes all that is shown, and clears", async () => {
    openCram();
    await pick(/川/);
    fireEvent.click(button(/Choose all/));
    expect(chosen()).toBe("2 chosen");
    expect(tray()).toEqual(["川", "山"]);
    fireEvent.click(button(/Clear/));
    expect(chosen()).toBe("Nothing chosen yet");
    expect(button(/Clear/).disabled).toBe(true);
  });

  it("shows the last eight in the panel", async () => {
    const many = Array.from({ length: 10 }, (_, n): CramItem => ({ ...YAMA, id: `${ID_A.slice(0, -2)}${n + 10}` as typeof ID_A, pattern: `札${n}` }));
    openCram(fakeClient({ items: async () => ({ ok: true, data: many }) }));
    await screen.findByRole("list", { name: "Cards to choose" });
    fireEvent.click(button(/Choose all/));
    expect(chosen()).toBe("10 chosen");
    expect(tray()).toEqual(["札2", "札3", "札4", "札5", "札6", "札7", "札8", "札9"]);
  });
});

describe("a chosen card", () => {
  const boxes = () =>
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this.closest(".cram-tray") ? new DOMRect(10, 700, 36, 50) : new DOMRect(100, 300, 72, 100);
    });

  it("lifts, then shrinks into its place in the panel", () => {
    expect(pathToTray(new DOMRect(100, 300, 72, 100), new DOMRect(10, 700, 36, 50))).toEqual([
      { transform: "translate(108px, -375px) scale(2)" },
      { offset: 0.32, transform: "translate(95.04px, -455px) scale(1.78)" },
      { transform: "none" },
    ]);
    const liftFrom = (top: number) => pathToTray(new DOMRect(0, top, 10, 10), new DOMRect(0, top, 10, 10))[1]!.transform;
    expect(liftFrom(0)).toBe("translate(0px, -20px) scale(1)");
    expect(liftFrom(50)).toBe("translate(0px, -40px) scale(1)");
  });

  it("flies from the shelf when it is pressed, and only then", async () => {
    boxes();
    openCram();
    await pick(/山/);
    expect(flights).toHaveLength(1);
    expect(flights[0]!.card.textContent).toBe("山");
    expect(flights[0]!.options.duration).toBe(620);
    await pick(/山/);
    fireEvent.click(button(/Choose all/));
    expect(flights).toHaveLength(1);
  });

  it("is in the panel at once under reduced motion", async () => {
    boxes();
    motion(true);
    openCram();
    await pick(/山/);
    expect(tray()).toEqual(["山"]);
    expect(flights).toEqual([]);
  });

  it("does not fly where the panel has no room for it", async () => {
    openCram();
    await pick(/山/);
    expect(flights).toEqual([]);
  });
});

describe("the way into practice", () => {
  it("practises the chosen cards in the order they were chosen", async () => {
    const client = fakeClient();
    openCram(client);
    await pick(/川/);
    await pick(/山/);
    fireEvent.click(button(/Practise/));
    expect(screen.getByTestId("where").textContent).toBe("/cram/practice");
    expect(await screen.findByText("to take")).toBeTruthy();
    expect(vi.mocked(client.question).mock.calls).toEqual([[ID_B], [ID_A]]);
  });

  it("goes straight to practice from a link that names cards, keeping the link", async () => {
    const client = fakeClient();
    openCram(client, `/cram?items=${ID_B},${ID_A}`);
    expect(screen.getByTestId("where").textContent).toBe(`/cram/practice?items=${ID_B},${ID_A}`);
    await screen.findByText("to take");
    expect(client.question).toHaveBeenCalledWith(ID_B);
    expect(client.items).not.toHaveBeenCalled();
  });

  it.each(["/cram?items=nope", "/cram/practice?items=nope"])("shows why, and the shelf, for %s", async (at) => {
    openCram(fakeClient(), at);
    expect((await screen.findByRole("alert")).textContent).toContain("does not name cards");
    expect(await card(/山/)).toBeTruthy();
  });

  it("shows the shelf when practice is opened with nothing chosen", async () => {
    openCram(fakeClient(), { pathname: "/cram/practice", state: { items: [{ id: "nope" }] } });
    expect(await card(/山/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("the cards a link names", () => {
  it("are read in order", () => {
    expect(askedFor(`?items=${ID_B},${ID_A}`)).toEqual({ items: [ID_B, ID_A].map((id) => ({ id, pattern: null })), error: null });
    expect(askedFor("")).toEqual({ items: [], error: null });
    expect(askedFor(`?level=n5&items=${ID_A}`).error).toBeNull();
  });

  it.each(["nope", `nope,${ID_A}`, `${ID_A},`, `${ID_A},,${ID_B}`, "", `${ID_A}&items=${ID_B}`])("are refused as a whole for ?items=%s", (items) => {
    expect(askedFor(`?items=${items}`)).toMatchObject({ items: [], error: expect.stringContaining("does not name cards") });
  });

  it("are at most 100", () => {
    const link = (n: number) => askedFor(`?items=${Array.from({ length: n }, () => ID_A).join(",")}`).items.length;
    expect([link(100), link(101)]).toEqual([100, 0]);
  });
});

describe("the cards one screen hands to the other", () => {
  it("come through unchanged, and anything else is nothing", () => {
    const items = [{ id: ID_A, pattern: "山" }, { id: ID_B, pattern: null }];
    expect(handedIn(hand(items))).toEqual(items);
    for (const state of [null, {}, { items: [] }, { items: [{ id: "x", pattern: "山" }] }, { items: [{ id: ID_A, pattern: "" }] }, { items, extra: 1 }]) expect(handedIn(state)).toEqual([]);
  });
});

describe("the query for a filter", () => {
  it("is the level, or the search across every level, with the Mastery when chosen", () => {
    expect(queryFor({ level: "N4", mastery: "", search: "" })).toEqual({ level: "N4", mastery: undefined });
    expect(queryFor({ level: "N4", mastery: "young", search: " 山 " })).toEqual({ q: "山", mastery: "young" });
  });
});
