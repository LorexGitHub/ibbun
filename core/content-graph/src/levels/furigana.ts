import { compareLevels, type JlptLevel } from "@ibbun/shared";

export type FuriganaSetting = "on" | "off" | "mixed";

export type FuriganaWord = { wordLevel: JlptLevel | null; textLevel: JlptLevel | null };

export const showsFurigana = (setting: FuriganaSetting, { wordLevel, textLevel }: FuriganaWord): boolean =>
  setting === "on" || (setting === "mixed" && (wordLevel === null || (textLevel !== null && compareLevels(wordLevel, textLevel) >= 0)));
