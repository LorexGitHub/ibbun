import { z } from "zod";
import { JLPT_LEVELS } from "@ibbun/shared";
import type { PathItem } from "@ibbun/content-graph";

export const ACTIVE_LEVELS = [...JLPT_LEVELS, "unlevelled"] as const;
export const ActiveLevel = z.enum(ACTIVE_LEVELS);
/** A JLPT Level a Learner studies, or Unlevelled. Grammar Points are the only Study Item, so a level is the whole path. */
export type ActiveLevel = z.infer<typeof ActiveLevel>;

export const levelOfItem = (item: PathItem): ActiveLevel => item.level ?? "unlevelled";

/** In ACTIVE_LEVELS order, without duplicates. */
export const normaliseLevels = (levels: ActiveLevel[]): ActiveLevel[] => {
  const picked = new Set(levels.map((l) => ActiveLevel.parse(l)));
  return ACTIVE_LEVELS.filter((l) => picked.has(l));
};

/** What a new Learner starts with, and what a Learner left with no saved level gets. */
export const DEFAULT_ACTIVE_LEVELS: ActiveLevel[] = ["N5"];
