import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import { LearnerId, StudyItemId, Timestamp } from "@ibbun/shared";
import { parseStrict, RowId } from "./parse.ts";

export const NewComprehensionMark = z.strictObject({
  learnerId: LearnerId,
  batchTextId: RowId,
  grammarPointId: StudyItemId,
  occurrence: z.number().int().min(0).max(10_000),
  mark: z.enum(["understood", "not_understood"]),
  at: Timestamp,
});
export type NewComprehensionMark = z.input<typeof NewComprehensionMark>;
export type ComprehensionMark = z.output<typeof NewComprehensionMark> & { id: string };

export type ComprehensionMarks = {
  record(mark: NewComprehensionMark, tx?: DbOrTx): Promise<ComprehensionMark>;
  forText(learnerId: LearnerId, batchTextId: string, tx?: DbOrTx): Promise<ComprehensionMark[]>;
};

export type ComprehensionMarkStore = {
  append(mark: ComprehensionMark, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, batchTextId: string, tx?: DbOrTx): Promise<ComprehensionMark[]>;
};

const latestPerOccurrence = (oldestFirst: ComprehensionMark[]) =>
  [...new Map(oldestFirst.map((m) => [`${m.grammarPointId}#${m.occurrence}`, m])).values()];

export const createComprehensionMarksOver = (store: ComprehensionMarkStore, newId: () => string): ComprehensionMarks => ({
  async record(input, tx) {
    const parsed = parseStrict(NewComprehensionMark, input, "comprehension mark");
    const mark = { ...parsed, at: new Date(parsed.at).toISOString(), id: newId() };
    await store.append(mark, tx);
    return mark;
  },
  async forText(learnerId, batchTextId, tx) {
    const id = parseStrict(RowId, batchTextId, "batchTextId");
    return latestPerOccurrence(await store.read(learnerId, id, tx));
  },
});
