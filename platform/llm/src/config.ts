import { z } from "zod";
import { MAX_TOKENS, type LlmRole, type TokenUsage } from "./llm.ts";

export const LLM_PRICES: Readonly<Record<string, { readonly input: number; readonly output: number }>> = {
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "gemma4:12b": { input: 0, output: 0 },
  "moonshotai.kimi-k2.5": { input: 0.72, output: 3.6 },
  "deepseek.v3.2": { input: 0.74, output: 2.22 },
};

const PricedModel = z.string().refine((model) => model in LLM_PRICES, { error: "has no price in LLM_PRICES" });

export const LlmConfig = z
  .strictObject({ generator: PricedModel, reviewer: PricedModel })
  .refine(({ generator, reviewer }) => generator !== reviewer, { error: "generator and reviewer must be different models" });
export type LlmConfig = z.output<typeof LlmConfig>;

const LlmEnv = z.strictObject({
  LLM_GENERATOR_MODEL: PricedModel.default("claude-sonnet-5-5"),
  LLM_REVIEWER_MODEL: PricedModel.default("claude-opus-5-5"),
});

// why: process.env holds every variable of the machine, so only the two read here are picked out.
const pick = (env: Readonly<Record<string, string | undefined>>, names: readonly string[]) =>
  Object.fromEntries(names.flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]])));

export const loadLlmConfig = (env: Readonly<Record<string, string | undefined>>): LlmConfig => {
  const read = LlmEnv.safeParse(pick(env, ["LLM_GENERATOR_MODEL", "LLM_REVIEWER_MODEL"]));
  if (!read.success) throw new Error(`invalid LLM config: ${z.prettifyError(read.error)}`);
  const config = LlmConfig.safeParse({ generator: read.data.LLM_GENERATOR_MODEL, reviewer: read.data.LLM_REVIEWER_MODEL });
  if (!config.success) throw new Error(`invalid LLM config: ${z.prettifyError(config.error)}`);
  return config.data;
};

export const modelFor = (config: LlmConfig, role: LlmRole) => config[role];

const Usage = z.strictObject({ inputTokens: z.number().int().min(0).max(MAX_TOKENS), outputTokens: z.number().int().min(0).max(MAX_TOKENS) });

export const costUsd = (model: string, usage: TokenUsage): number => {
  const price = LLM_PRICES[model];
  if (!price) throw new Error(`no price for model ${model}`);
  const counted = Usage.safeParse(usage);
  if (!counted.success) throw new Error(`invalid token usage: ${z.prettifyError(counted.error)}`);
  // why: no call sets prompt caching, so input and output tokens are the whole bill.
  return (counted.data.inputTokens * price.input + counted.data.outputTokens * price.output) / 1_000_000;
};
