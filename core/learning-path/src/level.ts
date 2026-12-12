import { z } from "zod";
import { JLPT_LEVELS } from "@ibbun/shared";
import type { PathItem } from "@ibbun/content-graph";

export const ACTIVE_LEVELS = [...JLPT_LEVELS, "unlevelled"] as const;
export const ActiveLevel = z.enum(ACTIVE_LEVELS);
export type ActiveLevel = z.infer<typeof ActiveLevel>;

export const levelOfItem = (item: PathItem): ActiveLevel => item.level || "unlevelled";

export const normaliseLevels = (levels: readonly ActiveLevel[]): ActiveLevel[] => ACTIVE_LEVELS.filter((l) => levels.includes(l));

export const DEFAULT_ACTIVE_LEVELS: ActiveLevel[] = ["N5"];
