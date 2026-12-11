import { describe, expect, it } from "vitest";
import { BAND_QUERY, clipPolygon, inDockOrder, levelOf, seaPath, STILL, step, surfaceAt, swell, waves, type Measure, type Sea } from "./sea.ts";

// A stage 1000px tall from the top of the window, with nothing on it yet.
const bare: Measure = { top: 0, height: 1000, sky: null, floor: null, band: false };
const fresh: Sea = { level: 0, y: null, amp: 0, kick: 0 };
const run = (frames: number, sea: Sea, input: Parameters<typeof step>[1]) => {
  for (let i = 0; i < frames; i++) sea = step(sea, input);
  return sea;
};

describe("levelOf", () => {
  it("sets the water from the screen's one number, between its low and high tide", () => {
    expect(levelOf({ low: 0.2, high: 0.6, at: 0 })).toBeCloseTo(0.2);
    expect(levelOf({ low: 0.2, high: 0.6, at: 0.5 })).toBeCloseTo(0.4);
    expect(levelOf({ low: 0.2, high: 0.6, at: 1 })).toBeCloseTo(0.6);
  });

  it("never goes past either tide, whatever the number says", () => {
    expect(levelOf({ low: 0.2, high: 0.6, at: 3 })).toBeCloseTo(0.6);
    expect(levelOf({ low: 0.2, high: 0.6, at: -1 })).toBeCloseTo(0.2);
  });

  it("holds still water at its own level", () => {
    expect(levelOf({ still: 0.3 })).toBe(0.3);
    expect(levelOf(STILL)).toBeGreaterThan(0);
    expect(levelOf(STILL)).toBeLessThan(0.5);
  });
});

describe("surfaceAt, the clamp", () => {
  it("puts the surface at the level, measured up from the stage's bottom", () => {
    expect(surfaceAt(0.25, bare)).toBe(750);
    expect(surfaceAt(0.25, { ...bare, top: 100 })).toBe(850);
  });

  it("lets the sky's content push the water down, so nothing you read ends up wet", () => {
    expect(surfaceAt(0.5, { ...bare, sky: 600 })).toBe(634);
    expect(surfaceAt(0.5, { ...bare, sky: 300 })).toBe(500);
  });

  it("lets the seabed's content pull the water up, so nothing you act on ends up dry", () => {
    expect(surfaceAt(0.1, { ...bare, floor: 700 })).toBe(686);
    expect(surfaceAt(0.5, { ...bare, floor: 700 })).toBe(500);
  });

  it("keeps the seabed under water when the sky and the seabed meet", () => {
    expect(surfaceAt(0.5, { ...bare, sky: 690, floor: 700 })).toBe(686);
  });
});

describe("step", () => {
  const water = { low: 0.2, high: 0.6, at: 1 };

  it("rises from the bottom of the stage and eases to the level instead of cutting", () => {
    const first = step(fresh, { water, measure: bare, reduced: false });
    expect(first.y!).toBeGreaterThan(990);
    expect(first.level).toBeGreaterThan(0);
    expect(first.level).toBeLessThan(0.6);
    const later = run(400, first, { water, measure: bare, reduced: false });
    expect(later.level).toBeCloseTo(0.6, 3);
    expect(later.y!).toBeCloseTo(400, 0);
  });

  it("eases the surface on from where it is, even at the top of the window", () => {
    const atTop = step({ level: 0.6, y: 0, amp: 0, kick: 0 }, { water, measure: bare, reduced: false });
    expect(atTop.y).toBeCloseTo(32, 6);
  });

  it("eases the level from the last screen's to the next screen's", () => {
    const settled = run(400, fresh, { water, measure: bare, reduced: false });
    const next = step(settled, { water: { still: 0.2 }, measure: bare, reduced: false });
    expect(next.level).toBeLessThan(0.6);
    expect(next.level).toBeGreaterThan(0.58);
  });

  it("jumps straight to the level, flat, under reduced motion", () => {
    const sea = step(swell(fresh), { water, measure: bare, reduced: true });
    expect(sea.level).toBe(0.6);
    expect(sea.y).toBe(400);
    expect(sea.amp).toBe(0);
    expect(waves(sea.y!, sea.amp, 3.7, 320).front.every((y) => y === 400)).toBe(true);
  });

  it("drops a swell sent under reduced motion, so none breaks later", () => {
    const sea = step(swell(fresh), { water, measure: bare, reduced: true });
    expect(sea.kick).toBe(0);
  });

  it("moves with full waves on a screen's number, and barely on still water", () => {
    const moving = run(400, fresh, { water, measure: bare, reduced: false });
    const still = run(400, fresh, { water: { still: 0.3 }, measure: bare, reduced: false });
    expect(moving.amp).toBeCloseTo(1, 2);
    expect(still.amp).toBeCloseTo(0.1, 2);
  });

  it("follows the clamp as content grows, easing there too", () => {
    const settled = run(400, fresh, { water, measure: bare, reduced: false });
    const pushed = step(settled, { water, measure: { ...bare, sky: 800 }, reduced: false });
    expect(pushed.y!).toBeGreaterThan(400);
    expect(pushed.y!).toBeLessThan(834);
    expect(run(400, pushed, { water, measure: { ...bare, sky: 800 }, reduced: false }).y!).toBeCloseTo(834, 0);
  });
});

describe("swell", () => {
  it("sends a swell along the surface that grows the waves, then dies away", () => {
    const calm = run(400, fresh, { water: { still: 0.3 }, measure: bare, reduced: false });
    const kicked = run(20, swell(calm), { water: { still: 0.3 }, measure: bare, reduced: false });
    expect(kicked.amp).toBeGreaterThan(calm.amp + 0.5);
    expect(run(600, kicked, { water: { still: 0.3 }, measure: bare, reduced: false }).amp).toBeCloseTo(0.1, 2);
  });
});

describe("waves", () => {
  it("draws a front wave across the whole width, one point every 16px, and a back wave above it", () => {
    const { front, back } = waves(500, 1, 0, 320);
    expect(front).toHaveLength(22);
    expect(back).toHaveLength(22);
    const mean = (ys: number[]) => ys.reduce((a, b) => a + b, 0) / ys.length;
    expect(mean(back)).toBeLessThan(mean(front));
  });

  it("swings within 18px of the surface at full waves, smoothly, and moves with time", () => {
    const { front } = waves(500, 1, 0, 4000);
    expect(Math.max(...front.map((y) => Math.abs(y - 500)))).toBeLessThanOrEqual(18);
    expect(Math.max(...front.slice(1).map((y, i) => Math.abs(y - front[i]!)))).toBeLessThan(4);
    expect(waves(500, 1, 1, 4000).front).not.toEqual(front);
  });

  it("is the sum of a long and a short wave, as the prototype drew it", () => {
    const { front, back } = waves(500, 1, 1, 32);
    expect(front[0]).toBeCloseTo(500 + 12 * Math.sin(0.9) + 6 * Math.sin(-1.4), 6);
    expect(front[1]).toBeCloseTo(500 + 12 * Math.sin(16 * 0.006 + 0.9) + 6 * Math.sin(16 * 0.017 - 1.4), 6);
    expect(back[1]).toBeCloseTo(490 + 9 * Math.sin(16 * 0.006 + 0.72 + 1.7) + 5 * Math.sin(16 * 0.017 - 1.1 + 1.7), 6);
  });

  it("lies flat with no waves, the back wave 10px above the front", () => {
    const calm = waves(500, 0, 0, 32);
    expect(calm.front).toEqual([500, 500, 500, 500]);
    expect(calm.back).toEqual([490, 490, 490, 490]);
  });
});

describe("seaPath", () => {
  it("fills from the surface down to the bottom of the window", () => {
    expect(seaPath([10, 12.345, 11], 32, 100)).toBe("M0 100 L0 10.0 L16 12.3 L32 11.0 L32 100 Z");
  });
});

describe("clipPolygon", () => {
  const surface = [50, 60, 70];

  it("keeps the dry copy above the surface, in the copy's own coordinates", () => {
    expect(clipPolygon(surface, { left: 10, top: 20 }, "dry", 900)).toBe(
      "polygon(-10px 30.0px, 6px 40.0px, 22px 50.0px, 22px -2020px, -10px -2020px)",
    );
  });

  it("keeps the wet copy below it", () => {
    expect(clipPolygon(surface, { left: 10, top: 20 }, "wet", 900)).toBe(
      "polygon(-10px 30.0px, 6px 40.0px, 22px 50.0px, 22px 2880px, -10px 2880px)",
    );
  });
});

describe("inDockOrder", () => {
  const place = (glyph?: string) => ({ glyph });

  it("puts the dock in the order 今 復 新 読 測 詰 辞 設", () => {
    const shuffled = [..."設辞詰測読新復今"].map(place);
    expect(inDockOrder(shuffled).map((p) => p.glyph).join("")).toBe("今復新読測詰辞設");
  });

  it("leaves out every place that has no glyph in the dock", () => {
    expect(inDockOrder([place("聞"), place(), place("復")]).map((p) => p.glyph)).toEqual(["復"]);
  });
});

describe("the band", () => {
  it("asks for the band below 640px of height or 480px of width", () => {
    expect(BAND_QUERY).toBe("(max-height: 639px), (max-width: 479px)");
  });

  it("holds the surface at the stage's bottom, the band's top edge, whatever the number says", () => {
    const band: Measure = { ...bare, height: 700, band: true };
    expect(surfaceAt(0.1, band)).toBe(700);
    expect(surfaceAt(0.9, band)).toBe(700);
    expect(surfaceAt(0.9, { ...band, sky: 690, floor: 300 })).toBe(700);
  });

  it("still animates the waves along the band's top edge, but never moves its level", () => {
    const band: Measure = { ...bare, height: 700, band: true };
    const sea = run(400, fresh, { water: { low: 0.2, high: 0.6, at: 1 }, measure: band, reduced: false });
    expect(sea.y).toBeCloseTo(700, 0);
    expect(sea.amp).toBeGreaterThan(0.9);
  });
});
