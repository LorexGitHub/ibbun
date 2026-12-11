import { z } from "zod";
import { ActiveLevel } from "@ibbun/learning-path/level";

export const ActiveLevels = z.strictObject({
  levels: z
    .array(ActiveLevel)
    .min(1)
    .refine((levels) => new Set(levels).size === levels.length, "levels must not repeat"),
});
export type ActiveLevels = z.infer<typeof ActiveLevels>;

export const ErrorBody = z.strictObject({ message: z.string().min(1).max(500) });

export const MAX_BODY_BYTES = 1024;
