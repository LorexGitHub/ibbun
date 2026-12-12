import { z } from "zod";

// why: easiest first
export const JLPT_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;

export const JlptLevel = z.enum(JLPT_LEVELS);
export type JlptLevel = z.infer<typeof JlptLevel>;

export const UNLEVELLED = "Unlevelled";

export const LevelBucket = z.enum([...JLPT_LEVELS, UNLEVELLED]);
export type LevelBucket = z.infer<typeof LevelBucket>;

// why: negative when `a` is easier than `b`
export const compareLevels = (a: JlptLevel, b: JlptLevel): number =>
  JLPT_LEVELS.indexOf(a) - JLPT_LEVELS.indexOf(b);
