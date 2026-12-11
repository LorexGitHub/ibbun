import { z } from "zod";
import type { Authoring, GenerationRequest } from "@ibbun/content-graph/authoring";
import type { Subject } from "../example-sentence/subject.ts";
import { LENGTH_TOLERANCE } from "../reading-passage/config.ts";

/**
 * What an attempt was given, kept on the request's context so the review can check the text against it:
 * the Study Items the prompt asked to bring back (earlier ones for a Batch Text, the weakest for a Practice Text)
 * and the range the text's length must fall in. Optional on the context: a request made before this has none.
 */
export const TextPlan = z.strictObject({
  givenIds: z.array(z.string()),
  length: z.strictObject({ min: z.number(), max: z.number() }),
});
export type TextPlan = z.output<typeof TextPlan>;

/** The lengths a text may have when asked for about `target` characters. */
export const lengthRange = (target: number): TextPlan["length"] => ({
  min: Math.round(target * (1 - LENGTH_TOLERANCE)),
  max: Math.round(target * (1 + LENGTH_TOLERANCE)),
});

/** The Study Item ids of the subjects given to the prompt (the first record of a subject is its Study Item). */
export const idsOf = (subjects: readonly Subject[]): string[] => subjects.map((s) => s.recordIds[0]!);

/** Rewrites the request's reason with the plan of the attempt about to run; a retry replaces the last attempt's plan. */
export const savePlan = (auth: Authoring, request: GenerationRequest, reasonWithPlan: string): Promise<void> =>
  auth.update("generationRequest", { id: request.id }, { reason: reasonWithPlan });
