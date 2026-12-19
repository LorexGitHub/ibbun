import type { z } from "zod";
import type { Authoring, GenerationRequest, GenerationRun } from "@ibbun/content-graph/authoring";
import type { Progress, Texts } from "@ibbun/progress";

export type Plan<S extends z.ZodType = z.ZodType> = {
  readonly templateVersion: string;
  readonly system: string;
  readonly prompt: string;
  readonly output: S;
  readonly inputs: unknown[];
  write(output: z.output<S>, run: GenerationRun): Promise<void>;
};

export const definePlan = <S extends z.ZodType>(plan: Plan<S>): Plan => plan as unknown as Plan;

export type Services = { progress: Progress; texts: Texts; now: () => Date; batchTextRetries: number };

export type FeedbackSource = "checks" | "review";

export type Kind = {
  readonly name: string;
  plan(auth: Authoring, request: GenerationRequest, feedback: string | undefined, services: Services, source?: FeedbackSource): Promise<Plan | null>;
};
