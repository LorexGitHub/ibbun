// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, path } from "../web/flight.ts";
import { PatternCard } from "../web/PatternCard.tsx";
import { BrowseScreen, ItemScreen } from "../web/screens.tsx";

const ID = "00000058-0000-7000-8000-000000000001";
const tile = { id: ID, type: "grammar_point", level: "N5", label: "〜は", pattern: "は", reading: null, meaning: "topic marker", mastery: "new" };
const page = {
  id: ID, level: "N5", locked: false, introduced: false, mastery: "new", examples: [], related: [], credits: [],
  detail: { title: "〜は", pattern: "は", forms: [], formation: ["N", "は"], register: "neutral", meaning: "topic marker", japaneseExplanation: null, notes: null },
};

const flown = vi.fn();
const calm = (reduced: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("reduced-motion") }));

beforeEach(() => {
  calm(false);
  flown.mockClear();
  Element.prototype.animate = flown;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 200, 92, 128));
  vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.includes("/items/") ? page : { level: "N5", items: [tile] })));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
});

const box = () =>
  render(
    <MemoryRouter initialEntries={["/browse"]}>
      <Routes>
        <Route path="/browse" element={<BrowseScreen />} />
        <Route path="/browse/items/:id" element={<ItemScreen />} />
      </Routes>
    </MemoryRouter>,
  );

const pressCard = async () => fireEvent.click(await screen.findByRole("link", { name: /^〜は/ }));
const start = (call: number) => (flown.mock.calls[call]![0] as Keyframe[])[0]!.transform as string;

describe("a card on its way", () => {
  it("shows the card at once while its page loads, turning it over as it flies", async () => {
    box();
    await pressCard();
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(document.querySelector(".pattern-front")!.textContent).toBe("は");
    expect(flown).toHaveBeenCalledTimes(1);
    expect(start(0)).toContain("rotateY(180deg)");
    await screen.findByRole("heading", { level: 1 });
    expect(flown).toHaveBeenCalledTimes(1);
  });

  it("flies back to its place in the box", async () => {
    box();
    await pressCard();
    await screen.findByRole("heading", { name: "〜は" });
    fireEvent.click(screen.getByRole("link", { name: "Back to your cards" }));
    await screen.findByRole("link", { name: /^〜は/ });
    expect(flown).toHaveBeenCalledTimes(2);
    expect(start(1)).toContain("rotateY(180deg)");
  });

  it("does not fly under reduced motion", async () => {
    calm(true);
    box();
    await pressCard();
    await screen.findByRole("heading", { name: "〜は" });
    expect(flown).not.toHaveBeenCalled();
  });
});

describe("a card that has not just left", () => {
  const arriveAfter = (ms: number) => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(-10_000);
    leave({ id: ID, pattern: "は", down: false }, document.body);
    clock.mockReturnValue(-10_000 + ms);
    render(<PatternCard id={ID} pattern="は" />);
  };

  it("still flies just before three seconds", () => {
    arriveAfter(2_999);
    expect(flown).toHaveBeenCalledTimes(1);
  });

  it("lies still from three seconds on", () => {
    arriveAfter(3_000);
    expect(flown).not.toHaveBeenCalled();
  });

  it("does not fly to a place that has no size", async () => {
    box();
    const link = await screen.findByRole("link", { name: /^〜は/ });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 0));
    fireEvent.click(link);
    await screen.findByRole("heading", { name: "〜は" });
    expect(flown).not.toHaveBeenCalled();
  });
});

describe("path", () => {
  const over = (from: DOMRect, to: DOMRect, turned: boolean) => path(from, to, turned)[1]!;

  it("rises on the way, most of the turn done and a little of the way and the size", () => {
    const keyframe = over(new DOMRect(0, 60, 100, 140), new DOMRect(300, 160, 200, 280), true);
    expect(keyframe.offset).toBe(0.32);
    expect(keyframe.transform).toBe("perspective(1400px) translate(-308px, -220px) scale(0.61) rotateY(144deg)");
  });

  it("rises at least 20px and at most 80px", () => {
    const same = (top: number) => over(new DOMRect(0, top, 100, 100), new DOMRect(0, top, 100, 100), false).transform;
    expect(same(0)).toContain("translate(0px, -20px)");
    expect(same(600)).toContain("translate(0px, -80px)");
  });

  it("starts where the card was, at its size, and ends in its new place", () => {
    const [from, , to] = path(new DOMRect(0, 0, 100, 140), new DOMRect(300, 100, 200, 280), false);
    expect(from!.transform).toBe("perspective(1400px) translate(-350px, -170px) scale(0.5) rotateY(0deg)");
    expect(to!.transform).toBe("perspective(1400px) translate(0px, 0px) scale(1) rotateY(0deg)");
  });
});
