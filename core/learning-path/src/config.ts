import { z } from "zod";
import { STRATEGIES, type StrategyName } from "./strategy.ts";

const Env = z.object({
  /** The one value that picks the live strategy version. */
  LEARNING_PATH_STRATEGY: z.enum(Object.keys(STRATEGIES) as [StrategyName, ...StrategyName[]]).default("grammar-v2"),
});

export type LearningPathConfig = { strategy: StrategyName };

export const DEFAULT_CONFIG: LearningPathConfig = { strategy: "grammar-v2" };

/** Reads the config from the environment. Throws, naming every problem, when a value is invalid. */
export const learningPathConfigFromEnv = (env: Record<string, string | undefined>): LearningPathConfig => {
  const parsed = Env.safeParse(env);
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return { strategy: parsed.data.LEARNING_PATH_STRATEGY };
};
