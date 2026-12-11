import type { JlptLevel } from "@ibbun/shared";
import { CHARACTERS_PER_EARLIER_ITEM, LENGTHS, PASSAGE_TYPES, UNLEVELLED_BAND_SIZE, UNLEVELLED_BANDS } from "./config.ts";

export type BatchLevel = JlptLevel | "unlevelled";

export const passageType = (level: BatchLevel, episode: number): string => {
  const types = PASSAGE_TYPES[level];
  return types[(episode - 1) % types.length]!;
};

export const targetLength = (level: BatchLevel, progress: number): number => {
  if (level === "unlevelled") {
    const band = Math.min(Math.floor(progress / UNLEVELLED_BAND_SIZE), UNLEVELLED_BANDS - 1);
    return along(LENGTHS.N1, band / (UNLEVELLED_BANDS - 1));
  }
  return along(LENGTHS[level], progress);
};

const along = ({ shortest, longest }: { shortest: number; longest: number }, share: number) =>
  Math.round(shortest + (longest - shortest) * Math.min(Math.max(share, 0), 1));

export const earlierItemCount = (length: number): number => Math.round(length / CHARACTERS_PER_EARLIER_ITEM);
