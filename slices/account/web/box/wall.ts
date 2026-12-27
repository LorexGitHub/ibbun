import { CARD } from "./ring.ts";

export type At = { x: number; y: number };
export type Slot = { x: number; y: number; side: number; late: number };
export type Wall = { scale: number; slots: Slot[] };

const OVERLAP = { width: CARD.width - 0.015, height: CARD.height - 0.015 };

const gridFor = (cards: number, width: number, height: number) =>
  Array.from({ length: Math.floor(cards / 2) }, (_, pair) => {
    const columns = pair * 2 + 2;
    const rows = Math.floor(cards / columns);
    return { columns, rows, scale: Math.max(width / (columns * OVERLAP.width), height / (rows * OVERLAP.height)) };
  }).sort((a, b) => a.scale - b.scale)[0]!;

export const wallOf = (cards: readonly At[], width: number, height: number): Wall => {
  const { columns, rows, scale } = gridFor(cards.length, width, height);
  const fromLeft = cards.map((card, id) => ({ ...card, id })).sort((a, b) => a.x - b.x);
  const slots: Slot[] = [];
  for (let start = 0; start < cards.length; start += rows) {
    const column = (start / rows) % columns;
    const across = column - (columns - 1) / 2;
    const fromTop = fromLeft.slice(start, start + rows).sort((a, b) => b.y - a.y);
    fromTop.forEach(({ id }, row) => {
      slots[id] = {
        x: across * OVERLAP.width * scale,
        y: ((rows - 1) / 2 - row) * OVERLAP.height * scale,
        side: Math.sign(across),
        late: (Math.abs(across) / columns) * 0.35 + (row / rows) * 0.14,
      };
    });
  }
  return { scale, slots };
};
