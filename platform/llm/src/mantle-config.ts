import { z } from "zod";
import { LLM_PRICES } from "./config.ts";
import { MAX_OUTPUT_TOKENS } from "./llm.ts";

const PricedModel = z.string().refine((model) => model in LLM_PRICES, { error: "has no price in LLM_PRICES" });
export const ServiceTier = z.enum(["flex", "default"]);
export type ServiceTier = z.output<typeof ServiceTier>;

const Role = z.strictObject({ model: PricedModel, serviceTier: ServiceTier });

export const MantleConfig = z
  .strictObject({
    region: z.string().regex(/^[a-z]{2}(-[a-z]+)+-\d{1,2}$/),
    generator: Role,
    reviewer: Role,
    temperature: z.number().min(0).max(2),
    maxTokens: z.number().int().min(1).max(MAX_OUTPUT_TOKENS),
    retry: z.strictObject({ maxAttempts: z.number().int().min(1).max(10), baseDelayMs: z.number().int().min(1).max(60_000) }),
  })
  .refine(({ generator, reviewer }) => generator.model !== reviewer.model, { error: "generator and reviewer must be different models" });
export type MantleConfig = z.output<typeof MantleConfig>;

const Count = (min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/)
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

const MantleEnv = z.strictObject({
  MANTLE_REGION: z.string().default("eu-north-1"),
  LLM_GENERATOR_MODEL: z.string().default("moonshotai.kimi-k2.5"),
  LLM_REVIEWER_MODEL: z.string().default("deepseek.v3.2"),
  MANTLE_GENERATOR_TIER: z.string().default("default"),
  MANTLE_REVIEWER_TIER: z.string().default("default"),
  MANTLE_MAX_ATTEMPTS: Count(1, 10).default(5),
  MANTLE_BASE_DELAY_MS: Count(1, 60_000).default(500),
});

const NAMES = Object.keys(MantleEnv.shape);

export const loadMantleConfig = (env: Readonly<Record<string, string | undefined>>): MantleConfig => {
  const picked = Object.fromEntries(NAMES.flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]])));
  const read = MantleEnv.safeParse(picked);
  if (!read.success) throw new Error(`invalid Mantle config: ${z.prettifyError(read.error)}`);
  const config = MantleConfig.safeParse({
    region: read.data.MANTLE_REGION,
    generator: { model: read.data.LLM_GENERATOR_MODEL, serviceTier: read.data.MANTLE_GENERATOR_TIER },
    reviewer: { model: read.data.LLM_REVIEWER_MODEL, serviceTier: read.data.MANTLE_REVIEWER_TIER },
    temperature: 0.7,
    maxTokens: 8000,
    retry: { maxAttempts: read.data.MANTLE_MAX_ATTEMPTS, baseDelayMs: read.data.MANTLE_BASE_DELAY_MS },
  });
  if (!config.success) throw new Error(`invalid Mantle config: ${z.prettifyError(config.error)}`);
  return config.data;
};
