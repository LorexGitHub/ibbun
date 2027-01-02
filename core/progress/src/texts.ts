import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import { JlptLevel, LearnerId, StudyItemId, Timestamp } from "@ibbun/shared";
import { Confidence } from "./confidence.ts";
import { Instant, nonBlank, parseStrict, RowId } from "./parse.ts";

const common = { learnerId: LearnerId, passageId: z.uuid(), at: Timestamp };

const storyId = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const written = { text: nonBlank(30), reading: nonBlank(60) };

const Story = z.strictObject({
  worldId: storyId,
  worldDescription: nonBlank(300),
  placeId: storyId,
  shapeId: storyId,
  mood: nonBlank(100).optional(),
  object: nonBlank(100).optional(),
  ending: nonBlank(200).optional(),
  themeWords: z.array(z.strictObject({ ...written, meaning: nonBlank(100) })).max(5),
  names: z.array(z.strictObject(written)).max(3),
});

export const NewBatchText = z.strictObject({
  ...common,
  kind: z.literal("batch"),
  level: z.union([JlptLevel, z.literal("unlevelled")]),
  episode: z.number().int().positive().max(100_000),
  studyItemIds: z.array(StudyItemId).min(1).max(500),
  episodeSummary: z.string().max(4000),
  cast: z.array(nonBlank(100)).max(50),
  passageType: nonBlank(100).optional(),
  story: Story.optional(),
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
export type BatchText = z.output<typeof NewBatchText> & { id: string; confidence: Confidence | null };
export type PracticeText = z.output<typeof NewPracticeText> & { id: string };
export type Text = BatchText | PracticeText;
export type TextKind = Text["kind"];
export type BatchConfidence = { passageId: string; confidence: Confidence | null; at: string };

const DAY_MS = 86_400_000;

export type Texts = {
  record(text: NewText, tx?: DbOrTx): Promise<Text>;
  batchTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<BatchText[]>;
  practiceTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<PracticeText[]>;
  unreadBatchTexts(learnerId: LearnerId, tx?: DbOrTx): Promise<BatchText[]>;
  markRead(learnerId: LearnerId, textId: string, at: Date, tx?: DbOrTx): Promise<void>;
  readAt(learnerId: LearnerId, textId: string, tx?: DbOrTx): Promise<string | null>;
  countLast24h(learnerId: LearnerId, kind: TextKind, at: Date, tx?: DbOrTx): Promise<number>;
  setConfidence(learnerId: LearnerId, textId: string, confidence: Confidence, tx?: DbOrTx): Promise<void>;
  batchConfidencesSince(since: Date, tx?: DbOrTx): Promise<BatchConfidence[]>;
};

export type TextStore = {
  append(text: Text, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, kind: TextKind, tx?: DbOrTx): Promise<Text[]>;
  markRead(learnerId: LearnerId, textId: string, at: Date, tx?: DbOrTx): Promise<void>;
  reads(learnerId: LearnerId, tx?: DbOrTx): Promise<Map<string, string>>;
  setConfidenceOnce(textId: string, confidence: Confidence, tx?: DbOrTx): Promise<boolean>;
  batchSince(since: Date, tx?: DbOrTx): Promise<BatchText[]>;
};

export const createTextsOver = (store: TextStore, newId: () => string): Texts => {
  // why: stories written at the same time are recorded with the same number, so a story's place in the order recorded is its episode
  const batchTexts = async (learnerId: LearnerId, tx?: DbOrTx) => ((await store.read(learnerId, "batch", tx)) as BatchText[]).map((text, i) => ({ ...text, episode: i + 1 }));
  const ownBatchText = async (learnerId: LearnerId, textId: string, tx?: DbOrTx) => {
    const id = parseStrict(RowId, textId, "textId");
    if (!(await batchTexts(learnerId, tx)).some((t) => t.id === id)) throw new Error(`${id} is not a Batch Text of this Learner`);
    return id;
  };
  return {
    async record(input, tx) {
      const parsed = parseStrict(NewText, input, "text");
      const base = { at: new Date(parsed.at).toISOString(), id: newId() };
      const text: Text = parsed.kind === "batch" ? { ...parsed, ...base, confidence: null } : { ...parsed, ...base };
      await store.append(text, tx);
      return text;
    },
    batchTexts,
    async unreadBatchTexts(learnerId, tx) {
      const read = await store.reads(learnerId, tx);
      return (await batchTexts(learnerId, tx)).filter((t) => !read.has(t.id));
    },
    async markRead(learnerId, textId, at, tx) {
      const id = await ownBatchText(learnerId, textId, tx);
      await store.markRead(learnerId, id, parseStrict(Instant, at, "at"), tx);
    },
    async setConfidence(learnerId, textId, confidence, tx) {
      const id = await ownBatchText(learnerId, textId, tx);
      const value = parseStrict(Confidence, confidence, "confidence");
      if (!(await store.setConfidenceOnce(id, value, tx))) throw new Error(`${id} already has a Confidence`);
    },
    async readAt(learnerId, textId, tx) {
      const id = parseStrict(RowId, textId, "textId");
      const reads = await store.reads(learnerId, tx);
      const read = reads.get(id);
      return read === undefined ? null : read;
    },
    async batchConfidencesSince(since, tx) {
      const from = parseStrict(Instant, since, "since");
      return (await store.batchSince(from, tx)).map(({ passageId, confidence, at }) => ({ passageId, confidence, at }));
    },
    practiceTexts: async (learnerId, tx) => (await store.read(learnerId, "practice", tx)) as PracticeText[],
    async countLast24h(learnerId, kind, at, tx) {
      const to = parseStrict(Instant, at, "at").getTime();
      const from = to - DAY_MS;
      return (await store.read(learnerId, kind, tx)).filter((t) => Date.parse(t.at) > from && Date.parse(t.at) <= to).length;
    },
  };
};
