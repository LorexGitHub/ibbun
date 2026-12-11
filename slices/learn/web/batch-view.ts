import type { Water } from "@ibbun/ui";
import type { BatchItem, QuizPrompt } from "../contract.ts";

/** A Grammar Point as a card shows it before it is taught: its title, nothing that gives it away. */
export type Face = { id: string; title: string };
export const faceOf = (item: BatchItem): Face => ({ id: item.lesson.studyItemId, title: item.lesson.title });

/** What the batch quiz asks: every item the Learner did not mark as Known. */
export const quizOf = (items: BatchItem[], known: string[]): QuizPrompt[] =>
  items.filter((i) => !known.includes(i.lesson.studyItemId)).map((i) => i.prompt);

/** No lesson is left at `at` and nothing waits for the quiz: items marked as Known need none. */
export const isOver = (items: BatchItem[], at: number, known: string[]) => !items[at] && quizOf(items, known).length === 0;

/** What a finished batch came to: how many items went into Reviews, and each item with how it was settled. */
export type Tally = { learned: number; items: (Face & { known: boolean })[] };
export const tallyOf = (items: BatchItem[], known: string[], learned: number): Tally => ({
  learned,
  items: items.map(faceOf).map((face) => ({ ...face, known: known.includes(face.id) })),
});

/** Learn's tides (ADR 0024): the sea rises from low to high tide as the batch's items are met, and stays at high tide through the quiz, the Batch Text and the Tally so it never drops between them. */
export const BATCH_TIDES = { low: 0.34, high: 0.62 } as const;
export const batchWater = (at: number): Water => ({ ...BATCH_TIDES, at });
export const HIGH_WATER = batchWater(1);

/** How many items are met after `met` lessons: the sea's position, 0 before the first and 1 after the last. */
export const metShare = (met: number, of: number) => (of === 0 ? 0 : Math.min(1, met / of));

/** A long pattern such as 〜てしまう gets the smaller floating glyph, so it fits the surface in one line. The 〜 is a marker, not a character of the pattern. */
export const glyphSize = (title: string): "large" | "small" => ([...title.replace(/[〜~]/g, "")].length > 2 ? "small" : "large");
