import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import { JlptLevel, LearnerId, StudyItemId, Timestamp } from "@ibbun/shared";
import { Instant, nonBlank, parseStrict, RowId } from "./parse.ts";

const common = { learnerId: LearnerId, passageId: z.uuid(), at: Timestamp };

export const NewBatchText = z.strictObject({
  ...common,
  kind: z.literal("batch"),
  level: z.union([JlptLevel, z.literal("unlevelled")]),
  episode: z.number().int().positive().max(100_000),
  studyItemIds: z.array(StudyItemId).min(1).max(500),
  episodeSummary: z.string().max(4000),
  cast: z.array(nonBlank(100)).max(50),
  passageType: nonBlank(100).optional(),
});

export const NewPracticeText = z.strictObject({
  ...common,
  kind: z.literal("practice"),
  level: JlptLevel,
  passageType: nonBlank(100),
  length: z.enum(["short", "medium", "exam"]),
  topic: nonBlank(200).optional(),
});

export const NewText = z.discriminatedUnion("kind", [NewBatchText, NewPracticeText]);
export type NewBatchText = z.input<typeof NewBatchText>;
export type NewPracticeText = z.input<typeof NewPracticeText>;
export type NewText = z.input<typeof NewText>;
export type BatchText = z.output<typeof NewBatchText> & { id: string };
export type PracticeText = z.output<typeof NewPracticeText> & { id: string };
export type Text = BatchText | PracticeText;
export type TextKind = Text["kind"];

const DAY_MS = 86_400_000;

export type Texts = {
  record(text: NewText, tx?: DbOrTx): Promise<Text>;
  batchTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<BatchText[]>;
  practiceTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<PracticeText[]>;
  unreadBatchTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<BatchText[]>;
  markRead(learnerId: LearnerId, textId: string, at: Date, tx?: DbOrTx): Promise<void>;
  readAt(learnerId: LearnerId, textId: string, tx?: DbOrTx): Promise<string | null>;
  countLast24h(learnerId: LearnerId, kind: TextKind, at: Date, tx?: DbOrTx): Promise<number>;
};

export type TextStore = {
  append(text: Text, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, kind: TextKind, tx?: DbOrTx): Promise<Text[]>;
  markRead(learnerId: LearnerId, textId: string, at: Date, tx?: DbOrTx): Promise<void>;
  reads(learnerId: LearnerId, tx?: DbOrTx): Promise<Map<string, string>>;
};

export const createTextsOver = (store: TextStore, newId: () => string): Texts => {
  const batchTexts = async (learnerId: LearnerId, tx?: DbOrTx) => (await store.read(learnerId, "batch", tx)) as BatchText[];
  return {
    async record(input, tx) {
      const parsed = parseStrict(NewText, input, "text");
      const text = { ...parsed, at: new Date(parsed.at).toISOString(), id: newId() };
      await store.append(text, tx);
      return text;
    },
    batchTexts,
    async unreadBatchTexts(learnerId, tx) {
      const read = await store.reads(learnerId, tx);
      return (await batchTexts(learnerId, tx)).filter((t) => !read.has(t.id));
    },
    async markRead(learnerId, textId, at, tx) {
      const id = parseStrict(RowId, textId, "textId");
      const when = parseStrict(Instant, at, "at");
      if (!(await batchTexts(learnerId, tx)).some((t) => t.id === id)) throw new Error(`${id} is not a Batch Text of this Learner`);
      await store.markRead(learnerId, id, when, tx);
    },
    async readAt(learnerId, textId, tx) {
      const id = parseStrict(RowId, textId, "textId");
      const reads = await store.reads(learnerId, tx);
      const read = reads.get(id);
      return read === undefined ? null : read;
    },
    practiceTexts: async (learnerId, tx) => (await store.read(learnerId, "practice", tx)) as PracticeText[],
    async countLast24h(learnerId, kind, at, tx) {
      const to = parseStrict(Instant, at, "at").getTime();
      const from = to - DAY_MS;
      return (await store.read(learnerId, kind, tx)).filter((t) => Date.parse(t.at) > from && Date.parse(t.at) <= to).length;
    },
  };
};
