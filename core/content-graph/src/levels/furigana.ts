import type { JlptLevel } from "@ibbun/shared";

/** The Learner's furigana setting, as `learner` stores it. */
export type FuriganaSetting = "on" | "off" | "mixed";

/** A Word with kanji and the text it sits in. A level is null when Unlevelled. */
export type FuriganaWord = { wordLevel: JlptLevel | null; textLevel: JlptLevel | null };

/**
 * Whether a Word with kanji gets furigana (batch-text.md#furigana). Mixed: only Words at the text's own level or
 * Unlevelled; in an Example the text's level is the Sentence's level. It reads no Learner data (ADR 0023).
 */
export const showsFurigana = (setting: FuriganaSetting, { wordLevel, textLevel }: FuriganaWord): boolean =>
  setting === "on" || (setting === "mixed" && (wordLevel === null || wordLevel === textLevel));
