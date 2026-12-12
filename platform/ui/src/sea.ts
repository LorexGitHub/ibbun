
export type Water = { readonly low: number; readonly high: number; readonly at: number } | { readonly still: number };

export const STILL: Water = { still: 0.2 };

export type Sea = { readonly level: number; readonly y: number | null; readonly amp: number; readonly kick: number };

export const BAND_QUERY = "(max-height: 639px), (max-width: 479px)";

export type Measure = { readonly top: number; readonly height: number; readonly sky: number | null; readonly floor: number | null; readonly band: boolean };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const levelOf = (water: Water) => ("still" in water ? water.still : water.low + (water.high - water.low) * clamp(water.at, 0, 1));

const waveHeightOf = (water: Water) => ("still" in water ? 0.1 : 1);

const SKY_ROOM = 34;
const SEABED_ROOM = 14;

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

export const step = (sea: Sea, { water, measure, reduced }: { water: Water; measure: Measure; reduced: boolean }): Sea => {
  const target = levelOf(water);
  if (reduced) return { level: target, y: surfaceAt(target, measure), amp: 0, kick: 0 };
  const level = sea.level + (target - sea.level) * LEVEL_EASE;
  const from = sea.y ?? measure.top + measure.height;
  const y = from + (surfaceAt(level, measure) - from) * SURFACE_EASE;
  const amp = sea.amp + (waveHeightOf(water) + sea.kick - sea.amp) * WAVE_EASE;
  return { level, y, amp, kick: sea.kick * SWELL_FADE };
};

export const swell = (sea: Sea): Sea => ({ ...sea, kick: sea.kick + 1.4 });

export const STEP = 16;

export const waves = (y: number, amp: number, t: number, width: number) => {
  const front: number[] = [];
  const back: number[] = [];
  for (let x = 0; x <= width + STEP; x += STEP) {
    front.push(y + amp * (12 * Math.sin(x * 0.006 + t * 0.9) + 6 * Math.sin(x * 0.017 - t * 1.4)));
    back.push(y - 10 + amp * (9 * Math.sin(x * 0.006 + t * 0.72 + 1.7) + 5 * Math.sin(x * 0.017 - t * 1.1 + 1.7)));
  }
  return { front, back };
};

export const seaPath = (wave: readonly number[], width: number, height: number) =>
  `M0 ${height} ${wave.map((y, i) => `L${i * STEP} ${y.toFixed(1)}`).join(" ")} L${width} ${height} Z`;

const FAR = 2000;

export const clipPolygon = (wave: readonly number[], box: { left: number; top: number }, side: "dry" | "wet", height: number) => {
  const line = wave.map((y, i) => `${i * STEP - box.left}px ${(y - box.top).toFixed(1)}px`);
  const right = (wave.length - 1) * STEP - box.left;
  const edge = side === "dry" ? -box.top - FAR : height - box.top + FAR;
  return `polygon(${[...line, `${right}px ${edge}px`, `${-box.left}px ${edge}px`].join(", ")})`;
};

export const DOCK = [..."今復新読測詰辞設"];

export const inDockOrder = <T extends { glyph?: string }>(places: readonly T[]): T[] =>
  places.filter((p) => p.glyph !== undefined && DOCK.includes(p.glyph)).sort((a, b) => DOCK.indexOf(a.glyph!) - DOCK.indexOf(b.glyph!));
