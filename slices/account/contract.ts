import { z } from "zod";
import { ActiveLevel } from "@ibbun/learning-path";

/** The JLPT Levels (or Unlevelled) a Learner studies. Learn offers Grammar Points from these only. */
export const ActiveLevels = z.object({ levels: z.array(ActiveLevel).transform((levels) => [...new Set(levels)]) });
export type ActiveLevels = z.infer<typeof ActiveLevels>;
