import { defineJob } from "@ibbun/jobs";
import { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { z } from "zod";

export { groupBatchTextPoints } from "./batch-text-points.ts";

export const BatchTextGenerate = defineJob(
  "batch-text.generate",
  z.strictObject({
    learnerId: LearnerId,
    level: z.union([JlptLevel, z.literal("unlevelled")]),
    itemIds: z.array(StudyItemId).nonempty(),
  }),
);

export const PracticeGenerate = defineJob(
  "practice.generate",
  z.strictObject({
    learnerId: LearnerId,
    practiceTextId: z.uuid(),
    level: JlptLevel,
    kind: z.enum(["passage", "dialogue"]),
  }),
);

export const ContentGenerate = defineJob(
  "content.generate",
  z.strictObject({ requestId: z.uuid(), feedback: z.string().min(1).optional(), feedbackSource: z.enum(["checks", "review"]).optional() }),
);

export const ContentReview = defineJob("content.review", z.strictObject({ requestId: z.uuid(), runId: z.uuid() }));
