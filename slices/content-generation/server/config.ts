import { z } from "zod";
import { parseStrict } from "../parse.ts";

export const GenerationConfig = z.strictObject({
  dailyTokenBudget: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  batchTextShare: z.number().positive().max(0.5),
  batchTextRetries: z.number().int().min(0).max(2),
});
export type GenerationConfig = z.output<typeof GenerationConfig>;

const Env = z.strictObject({ DAILY_TOKEN_BUDGET: z.string().regex(/^[1-9]\d{0,15}$/, "must be a positive whole number").optional() });

export const loadGenerationConfig = (env: Record<string, string | undefined>): GenerationConfig => {
  const { DAILY_TOKEN_BUDGET } = parseStrict(Env, { DAILY_TOKEN_BUDGET: env.DAILY_TOKEN_BUDGET }, "environment");
  return parseStrict(GenerationConfig, { dailyTokenBudget: DAILY_TOKEN_BUDGET === undefined ? 2_000_000 : Number(DAILY_TOKEN_BUDGET), batchTextShare: 0.5, batchTextRetries: 2 }, "generation config");
};
