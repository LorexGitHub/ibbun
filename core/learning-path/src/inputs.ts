import { z } from "zod";
import { ActiveLevel, ACTIVE_LEVELS } from "./level.ts";

export const MAX_BATCH = 100;
export const MAX_SEED_LENGTH = 128;

export const ActiveLevelSet = z
  .array(ActiveLevel)
  .max(ACTIVE_LEVELS.length)
  .refine((levels) => new Set(levels).size === levels.length, "levels must not repeat");

export const BatchSize = z.number().int().min(1).max(MAX_BATCH);

export const Seed = z.string().max(MAX_SEED_LENGTH).regex(/\S/, "seed must not be blank");

export const StoredPath = z.strictObject({ seed: Seed, activeLevels: ActiveLevelSet });
