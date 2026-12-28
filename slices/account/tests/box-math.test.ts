import { describe, expect, it } from "vitest";
import { STROKES } from "../web/box/art.ts";
import { cardAt, CARDS } from "../web/box/cards.ts";
import { clamp, damp, lerp, settle, smooth, swing } from "../web/box/easing.ts";
import { cardInRing, spinToFront, TALL, WIDE } from "../web/box/ring.ts";
import { wallOf } from "../web/box/wall.ts";

const rounded = (value: unknown) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v)));

describe("easing", () => {
  it.each([
    ["clamp", clamp, [0, 0, 0.25, 0.5, 0.75, 1, 1]],
    ["smooth", smooth, [0, 0, 0.1563, 0.5, 0.8438, 1, 1]],
    ["settle", settle, [0, 0, 0.6836, 0.9375, 0.9961, 1, 1]],
    ["swing", swing, [0, 0, 0.0313, 0.5, 0.9688, 1, 1]],
  ])("%s runs from 0 to 1 and holds at both ends", (_, ease, expected) => {
    expect(rounded([-1, 0, 0.25, 0.5, 0.75, 1, 2].map(ease))).toEqual(expected);
  });

  it("lerp and damp move from one value towards another", () => {
    expect([lerp(2, 6, 0), lerp(2, 6, 0.25), lerp(2, 6, 1)]).toEqual([2, 3, 6]);
    expect(rounded([damp(5, 1, 0, 2), damp(5, 1, 0.5, 2), damp(5, 1, 100, 2)])).toEqual([5, 2.4715, 1]);
  });
});

describe("the ring of cards", () => {
  it.each([["wide", WIDE], ["tall", TALL]] as const)("rises out of the box as approved, %s", (_, frame) => {
    const places = [0, 5, frame.cards / 2, frame.cards - 1];
    const seconds = [0.5, 1.2, 2, 6];
    expect(rounded(seconds.map((at) => places.map((place) => cardInRing(place, frame, at, 0.9, place === 5 ? 0.5 : 0))))).toMatchSnapshot();
  });

  it.each([["wide", WIDE], ["tall", TALL]] as const)("turns any card to the front the shortest way, %s", (_, frame) => {
    for (const spin of [-20, -1, 0, 2, 9.5])
      for (const place of [0, 3, 11, frame.cards - 1]) {
        const turned = spinToFront(place, frame, spin);
        const { x, z } = cardInRing(place, frame, 60, turned, 0);
        expect(x, `${place} from ${spin}`).toBeCloseTo(0, 5);
        expect(z).toBeGreaterThan(0);
        expect(Math.abs(turned - spin)).toBeLessThanOrEqual(Math.PI + 1e-9);
      }
  });

  it("keeps a card in the box until its turn comes", () => {
    expect(cardInRing(0, WIDE, 0.95, 0, 0).out).toBe(false);
    expect(cardInRing(0, WIDE, 1, 0, 0).out).toBe(true);
    expect(cardInRing(39, WIDE, 1, 0, 0).out).toBe(false);
  });
});

describe("the wall of cards that opens like doors", () => {
  const cards = Array.from({ length: 26 }, (_, i) => ({ x: Math.sin(i * 2.4) * 3, y: Math.cos(i * 1.7) * 2 }));

  it.each([[1280, 800], [390, 664], [780, 340], [768, 1024]])("covers a %ix%i screen without a hole", (across, down) => {
    const [width, height] = [across / 100, down / 100];
    const { scale, slots } = wallOf(cards, width, height);
    expect(slots.filter(Boolean)).toHaveLength(26);
    const covers = (x: number, y: number) => slots.some((slot) => Math.abs(slot.x - x) <= 0.29 * scale && Math.abs(slot.y - y) <= 0.405 * scale);
    for (let x = -0.5; x <= 0.5; x += 0.05) for (let y = -0.5; y <= 0.5; y += 0.05) expect(covers(x * width, y * height), `${x} ${y}`).toBe(true);
  });

  it("sends each card to the nearest place, each half to its own side", () => {
    expect(rounded(wallOf(cards, 4, 6))).toMatchSnapshot();
    expect(rounded(wallOf(cards.slice(0, 9), 8, 3))).toMatchSnapshot();
  });
});

describe("the drawing on the box", () => {
  it("deals every pattern before it repeats one", () => {
    const dealt = CARDS.map((_, place) => cardAt(place));
    expect(new Set(dealt).size).toBe(CARDS.length);
    expect(cardAt(CARDS.length)).toBe(cardAt(0));
    expect(cardAt(1).pattern).toEqual(["ことが", "できます"]);
  });

  it("is the approved pine, waves and sun", () => {
    expect(STROKES).toMatchSnapshot();
  });
});
