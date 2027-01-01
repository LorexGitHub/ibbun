import type { JlptLevel } from "@ibbun/shared";
import { CHARACTERS_PER_EARLIER_ITEM, LENGTHS } from "./config.ts";

export type BatchLevel = JlptLevel | "unlevelled";

export const targetLength = (level: JlptLevel, share: number): number => {
  const { shortest, longest } = LENGTHS[level];
  return Math.round(shortest + (longest - shortest) * Math.min(Math.max(share, 0), 1));
};

export const earlierItemCount = (length: number): number => Math.round(length / CHARACTERS_PER_EARLIER_ITEM);
