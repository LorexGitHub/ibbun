import { z } from "zod";
import { StudyItemId } from "@ibbun/shared";
import { ExampleId, Facet } from "../contract.ts";

export const FlagRequest = z.strictObject({ studyItemId: StudyItemId, exampleId: ExampleId, facet: Facet });
export type FlagRequest = z.infer<typeof FlagRequest>;
