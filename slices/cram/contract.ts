import { z } from "zod";
import { JlptLevel, StudyItemId } from "@ibbun/shared";

export const CramMastery = z.enum(["new", "learning", "young", "mature", "relearning"]);
export type CramMastery = z.infer<typeof CramMastery>;

export const MAX_QUERY_LENGTH = 100;
export const MAX_INPUT_LENGTH = 200;
export const MAX_ATTEMPTS = 50;
export const MAX_ANSWER_MS = 24 * 60 * 60 * 1000;
export const MAX_SUBMISSION_BYTES = 16 * 1024;

const Text = z.string().max(10_000);
const ExampleId = z.uuid();

const CramItem = z.strictObject({
  id: StudyItemId,
  type: z.enum(["kanji", "word", "grammar_point"]),
  level: JlptLevel.nullable(),
  label: Text,
  reading: Text.nullable(),
  meaning: Text.nullable(),
  mastery: CramMastery,
});
export type CramItem = z.infer<typeof CramItem>;
export const CramItems = z.array(CramItem).max(10_000);

export const ItemQuery = z
  .strictObject({
    q: z.string().max(MAX_QUERY_LENGTH).refine((q) => q.trim() !== "", "q is not blank").optional(),
    level: JlptLevel.optional(),
    mastery: CramMastery.optional(),
  })
  .refine((query) => query.q !== undefined || query.level !== undefined, { message: "give q or level" });
export type ItemQuery = z.infer<typeof ItemQuery>;

export const QuestionQuery = z.strictObject({ after: ExampleId.optional() });

export const FacetName = z.enum(["japanese", "meaning"]);
export type FacetName = z.infer<typeof FacetName>;

const Answer = z.strictObject({
  id: z.string().max(64),
  written: Text,
  reading: Text.nullish(),
  message: Text.nullish(),
});
const Answers = z.array(Answer).max(1_000);

const JapaneseAnswerData = z.strictObject({ facet: z.literal("japanese"), accepted: Answers, alternates: Answers, knownWrong: Answers });
const MeaningAnswerData = z.strictObject({
  facet: z.literal("meaning"),
  meanings: z.array(z.strictObject({ id: z.string().max(64), text: Text })).max(1_000),
  knownWrong: z.array(z.strictObject({ id: z.string().max(64), answer: Text, explanation: Text })).max(1_000),
});

const QuestionFacet = z.strictObject({ facet: FacetName, label: Text, answerData: z.discriminatedUnion("facet", [JapaneseAnswerData, MeaningAnswerData]) });
export type QuestionFacet = z.infer<typeof QuestionFacet>;

export const Question = z.strictObject({
  studyItemId: StudyItemId,
  exampleId: ExampleId,
  sentence: z.strictObject({ before: Text, target: Text, after: Text }),
  translationEn: Text.nullable(),
  hint: Text.nullable(),
  facets: z.array(QuestionFacet).min(1).max(2),
});
export type Question = z.infer<typeof Question>;

const Typed = z.strictObject({ facet: FacetName, input: z.string().max(MAX_INPUT_LENGTH) });
const Attempt = z.strictObject({ facet: FacetName, input: z.string().min(1).max(MAX_INPUT_LENGTH).refine((s) => s.trim() !== "", "an attempt is not blank") });

export const Submission = z
  .strictObject({
    studyItemId: StudyItemId,
    exampleId: ExampleId,
    facets: z.array(Typed).min(1).max(2),
    attempts: z.array(Attempt).max(MAX_ATTEMPTS),
    hintsOpened: z.array(z.literal("hint")).max(1),
    revealed: z.boolean(),
    timeToAnswerMs: z.number().int().nonnegative().max(MAX_ANSWER_MS).optional(),
  })
  .refine((s) => s.revealed || s.facets.every((f) => f.input.trim() !== ""), { message: "type an answer or reveal it", path: ["facets"] });
export type Submission = z.infer<typeof Submission>;

export const FacetOutcome = z.strictObject({
  facet: FacetName,
  outcome: z.enum(["pass", "fail", "retry"]),
  matchedAnswerId: z.string().max(64).optional(),
  message: Text.optional(),
});
export type FacetOutcome = z.infer<typeof FacetOutcome>;

export const Verdict = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("retry"), results: z.array(FacetOutcome).max(2) }),
  z.strictObject({ status: z.literal("graded"), passed: z.boolean(), results: z.array(FacetOutcome).max(2) }),
]);
export type Verdict = z.infer<typeof Verdict>;

export const ErrorBody = z.looseObject({ message: Text });
