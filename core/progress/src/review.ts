import { z } from "zod";
import { LearnerId, StudyItemId, Timestamp } from "@ibbun/shared";
import { nonBlank } from "./parse.ts";

export const ReviewKind = z.enum(["srs", "manual", "learn", "wrap-up", "ghost", "cram"]);
export type ReviewKind = z.infer<typeof ReviewKind>;

export const FacetResult = z.strictObject({
  facet: nonBlank(100),
  rawInput: z.string().max(2000),
  normalisedInput: z.string().max(2000),
  outcome: z.enum(["pass", "fail"]),
  matchedAnswerId: nonBlank(100).optional(),
});
export type FacetResult = z.infer<typeof FacetResult>;

export const ManualSource = z.enum(["placement", "learn-skip", "learn-now"]);

export const AnsweredBy = z.enum(["tap", "type"]);
export type AnsweredBy = z.infer<typeof AnsweredBy>;

const MAX_TIME_TO_ANSWER_MS = 86_400_000;

export const ReviewDetail = z.strictObject({
  exampleId: nonBlank(100).optional(),
  facets: z.array(FacetResult).max(50).optional(),
  attempts: z.array(z.strictObject({ facet: nonBlank(100), input: z.string().max(2000) })).max(200).optional(),
  hintsOpened: z.array(nonBlank(100)).optional(),
  revealed: z.boolean().optional(),
  timeToAnswerMs: z.number().int().nonnegative().max(MAX_TIME_TO_ANSWER_MS).optional(),
  answeredBy: AnsweredBy.optional(),
  source: ManualSource.optional(),
});
export type ReviewDetail = z.infer<typeof ReviewDetail>;

type Collections = "facets" | "attempts" | "hintsOpened" | "revealed";
export type CompleteDetail = Omit<ReviewDetail, Collections> & Required<Pick<ReviewDetail, Collections>>;

export const completeDetail = ({ facets = [], attempts = [], hintsOpened = [], revealed = false, ...rest }: ReviewDetail): CompleteDetail => ({
  ...rest,
  facets,
  attempts,
  hintsOpened,
  revealed,
});

export const NewReview = ReviewDetail.extend({
  learnerId: LearnerId,
  studyItemId: StudyItemId,
  kind: ReviewKind,
  passed: z.boolean(),
  at: Timestamp,
});
export type NewReview = z.input<typeof NewReview>;

export type Review = Omit<z.output<typeof NewReview>, Collections> & CompleteDetail & { id: string };
