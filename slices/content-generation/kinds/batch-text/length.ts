import { lengthRange, type TextPlan } from "../passage/plan.ts";
import type { BatchLevel } from "../passage/plan-numbers.ts";

const CHARACTERS_PER_POINT = 45;
const SHORTEST_TARGET = 150;
const SHORTEST = 100;
const LONGEST_N5 = 300;

export type BatchLength = TextPlan["length"] & { target: number };

export const batchLength = (level: BatchLevel, progressTarget: number, points: number): BatchLength => {
  const longest = level === "N5" ? LONGEST_N5 : Infinity;
  const target = Math.min(Math.max(progressTarget, points * CHARACTERS_PER_POINT, SHORTEST_TARGET), longest);
  const { min, max } = lengthRange(target);
  return { target, min: Math.max(min, SHORTEST), max: Math.min(max, longest) };
};
