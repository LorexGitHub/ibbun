import { z } from "zod";
import { STRATEGIES, type StrategyName } from "./strategy.ts";

const StrategyChoice = z.enum(Object.keys(STRATEGIES) as [StrategyName, ...StrategyName[]]);
const Env = z.strictObject({ LEARNING_PATH_STRATEGY: StrategyChoice.optional() });

export const LearningPathConfigSchema = z.strictObject({ strategy: StrategyChoice });
export type LearningPathConfig = z.infer<typeof LearningPathConfigSchema>;

export const DEFAULT_CONFIG: LearningPathConfig = { strategy: "grammar-v2" };

export const learningPathConfigFromEnv = (env: Record<string, string | undefined>): LearningPathConfig => {
  const parsed = Env.safeParse({ LEARNING_PATH_STRATEGY: env.LEARNING_PATH_STRATEGY });
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const { LEARNING_PATH_STRATEGY: strategy = DEFAULT_CONFIG.strategy } = parsed.data;
  return { strategy };
};
