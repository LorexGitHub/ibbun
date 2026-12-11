import { z } from "zod";
import { JlptLevel, StudyItemId } from "@ibbun/shared";

export { JlptLevel };

/** One Example of a Grammar Point: the Sentence and the span (string offsets) that shows the point. */
export const PlacementExample = z.object({ text: z.string(), target: z.object({ start: z.number().int(), end: z.number().int() }) });
export type PlacementExample = z.infer<typeof PlacementExample>;

/** One row of the ledger. A Known point is shown ticked and cannot be unticked: once Known, always Known. */
export const PlacementItem = z.object({
  id: StudyItemId,
  pattern: z.string(),
  meaning: z.string(),
  example: PlacementExample.nullable(),
  known: z.boolean(),
});
export type PlacementItem = z.infer<typeof PlacementItem>;

/** `GET /api/placement/:level` */
export const PlacementList = z.object({ level: JlptLevel, items: z.array(PlacementItem) });
export type PlacementList = z.infer<typeof PlacementList>;

/** `POST /api/placement/:level`: the Grammar Points the Learner ticked. */
export const PlacementSubmission = z.object({ studyItemIds: z.array(StudyItemId).min(1) });
export type PlacementSubmission = z.infer<typeof PlacementSubmission>;

/** How many points became Known; points that already were are not counted. */
export const PlacementResult = z.object({ recorded: z.number().int().nonnegative() });
export type PlacementResult = z.infer<typeof PlacementResult>;
