import type { TextPlan } from "../passage/plan.ts";
import type { BatchLevel } from "../passage/plan-numbers.ts";

const SHORTEST_TARGET = 250;
const LONGEST_TARGET = 350;
const LIMITS = { min: 200, max: 500 };
const UNLEVELLED_POINTS_TO_LONGEST = 800;

export type BatchLength = TextPlan["length"] & { target: number };

export const batchLength = (level: BatchLevel, progress: number): BatchLength => {
  const share = Math.min(level === "unlevelled" ? progress / UNLEVELLED_POINTS_TO_LONGEST : progress, 1);
  return { target: Math.round(SHORTEST_TARGET + (LONGEST_TARGET - SHORTEST_TARGET) * share), ...LIMITS };
};
