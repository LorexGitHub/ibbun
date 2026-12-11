import { z } from "zod";
import { StudyItemId } from "@ibbun/shared";
import { Facet } from "../contract.ts";

/** "My answer was right" for one graded facet of the Learner's latest Review of an Example. The input is read from the Review log, never sent. */
export const FlagRequest = z.object({ studyItemId: StudyItemId, exampleId: z.string().min(1), facet: Facet });
export type FlagRequest = z.infer<typeof FlagRequest>;
