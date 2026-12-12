import type { Water } from "@ibbun/ui";
import type { BatchItem, QuizPrompt } from "../contract.ts";

export type Face = { id: string; title: string };
export const faceOf = (item: BatchItem): Face => ({ id: item.lesson.studyItemId, title: item.lesson.title });

export const quizOf = (items: BatchItem[], known: string[]): QuizPrompt[] =>
  items.filter((i) => !known.includes(i.lesson.studyItemId)).map((i) => i.prompt);

export const isOver = (items: BatchItem[], at: number, known: string[]) => !items[at] && quizOf(items, known).length === 0;

export type Tally = { learned: number; items: (Face & { known: boolean })[] };
export const tallyOf = (items: BatchItem[], known: string[], learned: number): Tally => ({
  learned,
  items: items.map(faceOf).map((face) => ({ ...face, known: known.includes(face.id) })),
});

export const BATCH_TIDES = { low: 0.34, high: 0.62 } as const;
export const batchWater = (at: number): Water => ({ ...BATCH_TIDES, at });
export const HIGH_WATER = batchWater(1);

export const metShare = (met: number, of: number) => (of === 0 ? 0 : Math.min(1, met / of));

export const glyphSize = (title: string): "large" | "small" => ([...title.replace(/[〜~]/g, "")].length > 2 ? "small" : "large");
