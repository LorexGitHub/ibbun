// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { path } from "../web/flight.ts";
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
  });

  it("does not fly under reduced motion", async () => {
    calm(true);
    box();
    await pressCard();
    await screen.findByRole("heading", { name: "〜は" });
    expect(flown).not.toHaveBeenCalled();
  });
});

describe("path", () => {
  it("starts where the card was, at its size, and ends in its new place", () => {
    const [from, , to] = path(new DOMRect(0, 0, 100, 140), new DOMRect(300, 100, 200, 280), false);
    expect(from!.transform).toBe("perspective(1400px) translate(-350px, -170px) scale(0.5) rotateY(0deg)");
    expect(to!.transform).toBe("perspective(1400px) translate(0px, 0px) scale(1) rotateY(0deg)");
  });
});
