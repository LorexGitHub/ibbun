// The Tide sea (ADR 0024) as pure functions: where the surface sits, how it moves, and the shapes drawn from it.
// tide.tsx runs them once a frame against the page.

/**
 * What a screen asks of the sea. Levels are fractions of the stage's height, measured up from its bottom.
 * A screen with a number sets a low and a high tide and how far between them it is; a screen without one holds still water.
 */
export type Water = { readonly low: number; readonly high: number; readonly at: number } | { readonly still: number };

/** Where a screen with no number of its own keeps the water: low, leaving the sky its room. */
export const STILL: Water = { still: 0.2 };

/** The sea between frames: its level, where its surface is drawn (null before the first frame), how high its waves are and any swell. */
export type Sea = { readonly level: number; readonly y: number | null; readonly amp: number; readonly kick: number };

/** Short windows and phones in portrait: below 640px of height or 480px of width the sea is a fixed band at the bottom (ADR 0024). The one place the line is drawn; the CSS repeats it in a media query. */
export const BAND_QUERY = "(max-height: 639px), (max-width: 479px)";

/** The page this frame: the stage's top and height, the lowest bottom of the sky's content and the highest top of the seabed's (null when there is none), and whether the sea is a band. In a band the stage ends where the band starts. */
export type Measure = { readonly top: number; readonly height: number; readonly sky: number | null; readonly floor: number | null; readonly band: boolean };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const levelOf = (water: Water) => ("still" in water ? water.still : water.low + (water.high - water.low) * clamp(water.at, 0, 1));

/** Still water (凪) barely moves; a screen's number moves in full waves. */
const waveHeightOf = (water: Water) => ("still" in water ? 0.1 : 1);

const SKY_ROOM = 34;
const SEABED_ROOM = 14;

/** Where the surface goes for a level (in a band, the band's top edge, whatever the level): never over the sky's content, never off the seabed's. Content wins over the number; the seabed wins over the sky. */
export const surfaceAt = (level: number, page: Measure) => {
  if (page.band) return page.top + page.height;
  const wanted = page.top + page.height * (1 - level);
  const dry = page.sky === null ? wanted : Math.max(wanted, page.sky + SKY_ROOM);
  return page.floor === null ? dry : Math.min(dry, page.floor - SEABED_ROOM);
};

const LEVEL_EASE = 0.04;
const SURFACE_EASE = 0.08;
const WAVE_EASE = 0.06;
const SWELL_FADE = 0.95;

/** One frame. The level eases to the screen's and the surface to the clamp; under reduced motion both jump and the sea is flat. */
export const step = (sea: Sea, { water, measure, reduced }: { water: Water; measure: Measure; reduced: boolean }): Sea => {
  const target = levelOf(water);
  if (reduced) return { level: target, y: surfaceAt(target, measure), amp: 0, kick: 0 };
  const level = sea.level + (target - sea.level) * LEVEL_EASE;
  const from = sea.y ?? measure.top + measure.height;
  const y = from + (surfaceAt(level, measure) - from) * SURFACE_EASE;
  const amp = sea.amp + (waveHeightOf(water) + sea.kick - sea.amp) * WAVE_EASE;
  return { level, y, amp, kick: sea.kick * SWELL_FADE };
};

/** A correct answer: a swell runs along the surface and dies away. */
export const swell = (sea: Sea): Sea => ({ ...sea, kick: sea.kick + 1.4 });

/** Points are this far apart along the surface. */
export const STEP = 16;

/** The front and back waves across the width and one step past it, one height every STEP px: a long wave and a short one, the back wave 10px higher and out of phase. */
export const waves = (y: number, amp: number, t: number, width: number) => {
  const front: number[] = [];
  const back: number[] = [];
  for (let x = 0; x <= width + STEP; x += STEP) {
    front.push(y + amp * (12 * Math.sin(x * 0.006 + t * 0.9) + 6 * Math.sin(x * 0.017 - t * 1.4)));
    back.push(y - 10 + amp * (9 * Math.sin(x * 0.006 + t * 0.72 + 1.7) + 5 * Math.sin(x * 0.017 - t * 1.1 + 1.7)));
  }
  return { front, back };
};

/** An SVG path that fills from a wave down to the bottom of the window. */
export const seaPath = (wave: readonly number[], width: number, height: number) =>
  `M0 ${height} ${wave.map((y, i) => `L${i * STEP} ${y.toFixed(1)}`).join(" ")} L${width} ${height} Z`;

/** Far enough past any edge that a clip polygon covers the whole copy. */
const FAR = 2000;

/** The clip that keeps one copy of display type on its side of the surface, in the copy's own coordinates. */
export const clipPolygon = (wave: readonly number[], box: { left: number; top: number }, side: "dry" | "wet", height: number) => {
  const line = wave.map((y, i) => `${i * STEP - box.left}px ${(y - box.top).toFixed(1)}px`);
  const right = (wave.length - 1) * STEP - box.left;
  const edge = side === "dry" ? -box.top - FAR : height - box.top + FAR;
  return `polygon(${[...line, `${right}px ${edge}px`, `${-box.left}px ${edge}px`].join(", ")})`;
};

/** The dock's glyphs, in order: Today, Reviews, Learn, Reading, Placement, Cram, Library, Settings. */
export const DOCK = [..."今復新読測詰辞設"];

/** The places the dock shows, in the dock's order. A place whose glyph isn't in the dock stays off it. */
export const inDockOrder = <T extends { glyph?: string }>(places: readonly T[]): T[] =>
  places.filter((p) => p.glyph !== undefined && DOCK.includes(p.glyph)).sort((a, b) => DOCK.indexOf(a.glyph!) - DOCK.indexOf(b.glyph!));
