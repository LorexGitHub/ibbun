import { z } from "zod";
import type { Authoring, GenerationRequest } from "@ibbun/content-graph/authoring";
import type { Subject } from "../example-sentence/subject.ts";
import { LENGTH_TOLERANCE } from "../reading-passage/config.ts";

export const TextPlan = z.strictObject({
  givenIds: z.array(z.string().min(1).max(100)).max(500),
  length: z.strictObject({ min: z.number().int().nonnegative().max(100_000), max: z.number().int().nonnegative().max(100_000) }),
});
export type TextPlan = z.output<typeof TextPlan>;

export const lengthRange = (target: number): TextPlan["length"] => ({
  min: Math.round(target * (1 - LENGTH_TOLERANCE)),
  max: Math.round(target * (1 + LENGTH_TOLERANCE)),
});

export const idsOf = (subjects: readonly Subject[]): string[] => subjects.map((s) => s.recordIds[0]!);

export const savePlan = (auth: Authoring, request: GenerationRequest, reasonWithPlan: string): Promise<void> =>
  auth.update("generationRequest", { id: request.id }, { reason: reasonWithPlan });
