import { z } from "zod";
import { StudyItemId } from "@ibbun/shared";

export const Facet = z.literal("cloze");
export type Facet = z.infer<typeof Facet>;

export const MAX_INPUT_LENGTH = 200;
export const MAX_ATTEMPTS = 50;
export const MAX_ANSWER_MS = 24 * 60 * 60 * 1000;

export const ExampleId = z.string().min(1).max(64);

const Answer = z.strictObject({
  id: z.string().min(1).max(64),
  written: z.string().min(1).max(MAX_INPUT_LENGTH),
  reading: z.string().max(MAX_INPUT_LENGTH).nullish(),
  message: z.string().max(MAX_INPUT_LENGTH).nullish(),
});

const MAX_ANSWERS = 50;
const answers = z.array(Answer).max(MAX_ANSWERS);

export const AnswerData = z.strictObject({ facet: z.literal("japanese"), accepted: answers, alternates: answers, knownWrong: answers });
export type AnswerData = z.infer<typeof AnswerData>;

export const Hint = z.enum(["hint", "translation", "explanation"]);
export type Hint = z.infer<typeof Hint>;

const Text = z.string().max(10_000);

export const AnswerMode = z.enum(["tap", "type"]);
export type AnswerMode = z.infer<typeof AnswerMode>;

export const GrabCard = z.strictObject({ studyItemId: StudyItemId, pattern: z.string().min(1).max(200), meaning: Text });
export type GrabCard = z.infer<typeof GrabCard>;

export const ReviewPrompt = z.strictObject({
  studyItemId: StudyItemId,
  exampleId: ExampleId,
  sentence: z.strictObject({ before: Text, target: Text, after: Text }),
  translationEn: Text.nullable(),
  japaneseExplanation: Text.nullable(),
  hint: Text.nullable(),
  facets: z.array(z.strictObject({ facet: Facet, answerData: AnswerData })).min(1).max(1),
  answer: AnswerMode,
  cards: z.array(GrabCard).min(1).max(8),
});
export type ReviewPrompt = z.infer<typeof ReviewPrompt>;

export const DueResponse = z.strictObject({
  preferences: z.strictObject({
    convertRomaji: z.boolean(),
    explanations: z.enum(["english", "japanese", "both"]),
  }),
  reviews: z.array(ReviewPrompt).max(50),
  // why: only `/due` sends these two, so the other review lists omit the keys
  nextDue: z.string().max(40).nullable().optional(),
  limitReached: z.boolean().optional(),
});
export type DueResponse = z.infer<typeof DueResponse>;

// why: only `srs` feeds the Scheduler; `wrap-up` and `ghost` are logged and never change Mastery
export const AnswerKind = z.enum(["srs", "wrap-up", "ghost"]);
export type AnswerKind = z.infer<typeof AnswerKind>;

const Input = z.string().max(MAX_INPUT_LENGTH);
const Attempt = z.string().min(1).max(MAX_INPUT_LENGTH).refine((s) => s.trim() !== "", "an attempt is not blank");

const FacetInput = z.strictObject({ facet: Facet, input: Input, attempts: z.array(Attempt).max(MAX_ATTEMPTS) });

export const SubmitRequest = z
  .strictObject({
    kind: AnswerKind,
    studyItemId: StudyItemId,
    exampleId: ExampleId,
    facets: z.array(FacetInput).min(1).max(1),
    hintsOpened: z.array(Hint).max(Hint.options.length),
    revealed: z.boolean(),
    taken: StudyItemId.optional(),
    timeToAnswerMs: z.number().int().nonnegative().max(MAX_ANSWER_MS).optional(),
  })
  .refine((r) => new Set(r.hintsOpened).size === r.hintsOpened.length, { message: "hintsOpened lists each hint once", path: ["hintsOpened"] })
  .refine((r) => r.revealed || r.taken !== undefined || r.facets.every((f) => f.input.trim() !== ""), { message: "take a card, type an answer or reveal it", path: ["facets"] })
  .refine((r) => r.taken === undefined || (!r.revealed && r.facets.every((f) => f.input === "")), { message: "a taken card is the whole answer", path: ["taken"] });
export type SubmitRequest = z.input<typeof SubmitRequest>;
export type Submission = z.output<typeof SubmitRequest>;

export const SubmitResponse = z.strictObject({
  passed: z.boolean(),
  facets: z
    .array(z.strictObject({ facet: Facet, outcome: z.enum(["pass", "fail"]), matchedAnswerId: z.string().max(64).optional(), message: z.string().max(MAX_INPUT_LENGTH).optional() }))
    .max(1),
});
export type SubmitResponse = z.infer<typeof SubmitResponse>;
