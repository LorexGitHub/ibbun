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
