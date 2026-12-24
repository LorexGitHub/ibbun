import type { BatchItem, QuizPrompt } from "../contract.ts";

export type Face = { id: string; pattern: string };
export const faceOf = (item: BatchItem): Face => ({ id: item.lesson.studyItemId, pattern: item.lesson.pattern });

export const quizOf = (items: BatchItem[], known: string[]): QuizPrompt[] =>
  items.filter((i) => !known.includes(i.lesson.studyItemId)).map((i) => i.prompt);

export const isOver = (items: BatchItem[], at: number, known: string[]) => !items[at] && quizOf(items, known).length === 0;

export type Tally = { learned: number; items: (Face & { known: boolean })[] };
export const tallyOf = (items: BatchItem[], known: string[], learned: number): Tally => ({
  learned,
  items: items.map(faceOf).map((face) => ({ ...face, known: known.includes(face.id) })),
});
