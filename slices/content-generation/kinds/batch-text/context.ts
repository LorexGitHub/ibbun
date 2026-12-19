import { z } from "zod";
import { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { TextPlan } from "../passage/plan.ts";
import { reasonCodec } from "../passage/reason.ts";

export const BatchContext = z.strictObject({
  learnerId: LearnerId,
  level: z.union([JlptLevel, z.literal("unlevelled")]),
  itemIds: z.array(StudyItemId).min(1).max(500),
  plan: TextPlan.optional(),
  fixed: z.literal(true).optional(),
});
export type BatchContext = z.output<typeof BatchContext>;

export const { reasonOf, contextOf } = reasonCodec("batch-text ", BatchContext);
