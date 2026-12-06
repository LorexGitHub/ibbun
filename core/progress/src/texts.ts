import { z   } from "zod";
  import type { DbOrTx } from "@ibbun/db";
  import { JlptLevel, LearnerId, StudyItemId, Timestamp } from "@ibbun/shared";
  
  const common = { learnerId: LearnerId, passageId: z.uuid(), at: Timestamp };
  
  /** The Learner's own record of a Batch Text; the passage is in `content-graph` (batch-text.md#storage). */
  export const NewBatchText = z.object({
    ...common,
    kind: z.literal("batch"),
    /** The batch's hardest level, Unlevelled counting as hardest. */
    level: z.union([JlptLevel, z.literal("unlevelled")]),
    episode: z.number().int().positive(),
    studyItemIds: z.array(StudyItemId).min(1),
    episodeSummary: z.string(),
    cast: z.array(z.string().min(1)),
    /** The JLPT passage type the episode was written as (batch-text.md#style). Older records have none. */
    passageType: z.string().min(1).optional(),
  });
  
  /** What a Learner generated at a Cleared Level (docs/adr/0013-practice-texts-after-a-cleared-level.md). A Reading Passage. */
  export const NewPracticeText = z.object({
    ...common,
    kind: z.literal("practice"),
    level: JlptLevel,
    /** A JLPT passage type, or "any". */
    passageType: z.string().min(1),
    length: z.enum(["short", "medium", "exam"]),
    topic: z.string().min(1).optional(),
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
  
  /** The `progress` interface for a Learner's Batch Texts and Practice Texts. */
  export type Texts = {
    record(text: NewText, tx?: DbOrTx): Promise<Text>;
    /** Oldest first; the last one carries the story on. */
    batchTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<BatchText[]>;
    practiceTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<PracticeText[]>;
    /** Batch Texts the Learner has not finished reading, oldest first (ADR 0020). */
    unreadBatchTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<BatchText[]>;
    /** Marks a Batch Text read. Reading it again keeps the first time. Refuses a text that is not the Learner's Batch Text. */
    markRead(learnerId: LearnerId, textId: string, at: Date, tx?: DbOrTx): Promise<void>;
    /** When the Learner finished the Batch Text, or null while it is Unread. */
    readAt(learnerId: LearnerId, textId: string, tx?: DbOrTx): Promise<string | null>;
    /** How many of one kind the Learner got in the 24 h before `at`, for the per-Learner limits. */
    countLast24h(learnerId: LearnerId, kind: TextKind, at: Date, tx?: DbOrTx): Promise<number>;
  };
  
  /** Where Texts keeps its records. Reads are oldest first. */
  export type TextStore = {
    append(text: Text, tx?: DbOrTx): Promise<void>;
    read(learnerId: LearnerId, kind: TextKind, tx?: DbOrTx): Promise<Text[]>;
    /** Keeps the first time a Learner read a text. */
    markRead(learnerId: LearnerId, textId: string, at: Date, tx?: DbOrTx): Promise<void>;
    /** The time each of the Learner's texts was read, by text ID. */
    reads(learnerId: LearnerId, tx?: DbOrTx): Promise<Map<string, string>>;
  };
  
  export const createTextsOver = (store: TextStore, newId: () => string): Texts => {
  const batchTexts = async (learnerId: LearnerId, tx?: DbOrTx) => (await store.read(learnerId, "batch", tx)) as BatchText[];
  return {
    async record(input, tx) {
      const parsed = NewText.parse(input);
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
      if (!(await batchTexts(learnerId, tx)).some((t) => t.id === textId)) throw new Error(`${textId} is not a Batch Text of this Learner`);
      await store.markRead(learnerId, textId, at, tx);
    },
    async readAt(learnerId, textId, tx) {
      const reads = await store.reads(learnerId, tx);
      return reads.has(textId) ? reads.get(textId)! : null;
    },
    practiceTexts: async (learnerId, tx) => (await store.read(learnerId, "practice", tx)) as PracticeText[],
    async countLast24h(learnerId, kind, at, tx) {
      const from = at.getTime() - DAY_MS;
      return (await store.read(learnerId, kind, tx)).filter((t) => Date.parse(t.at) > from && Date.parse(t.at) <= at.getTime()).length;
    },
  };
};
