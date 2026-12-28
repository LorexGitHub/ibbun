import { z } from "zod";
import { JlptLevel, StudyItemId } from "@ibbun/shared";

export { JlptLevel };

export const MAX_SUBMITTED_POINTS = 2000;
const Text = z.string().max(2000);

export const PlacementItem = z.strictObject({
  id: StudyItemId,
  label: Text.min(1),
  pattern: Text.min(1),
  meaning: Text,
  known: z.boolean(),
});
export type PlacementItem = z.infer<typeof PlacementItem>;

export const PlacementList = z.strictObject({ level: JlptLevel, items: z.array(PlacementItem).max(5000) });
export type PlacementList = z.infer<typeof PlacementList>;

export const PlacementSubmission = z.strictObject({
  studyItemIds: z
    .array(StudyItemId)
    .min(1)
    .max(MAX_SUBMITTED_POINTS)
    .refine((ids) => new Set(ids).size === ids.length, "studyItemIds must not repeat an id"),
});
export type PlacementSubmission = z.infer<typeof PlacementSubmission>;

export const PlacementResult = z.strictObject({ recorded: z.number().int().nonnegative() });
export type PlacementResult = z.infer<typeof PlacementResult>;
