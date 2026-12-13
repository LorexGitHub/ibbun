import { compareLevels, type JlptLevel } from "@ibbun/shared";
import type { Token } from "../../schema.ts";

export type Level = JlptLevel | null;

export type LinkedWord = { id: string; level: Level };

export type LinkedToken = Token & { word: LinkedWord | null };

export type LinkedGrammar = { id: string; level: Level };

export type CheckedSentence = {
  text: string;
  translationEn: string | null;
  tokens: LinkedToken[];
  grammar: LinkedGrammar[];
};

export type Failure = { check: string; message: string };

const NOT_CONTENT = new Set(["助詞", "助動詞", "補助記号", "記号", "空白", "接頭辞", "接尾辞"]);

export const isUncounted = (token: Token): boolean =>
  token.partOfSpeech[1] === "固有名詞" || token.partOfSpeech[1] === "数詞";

export const isContent = (token: Token): boolean => {
  const [major = ""] = token.partOfSpeech;
  return !NOT_CONTENT.has(major) && !isUncounted(token);
};

export const withinLevel = (level: JlptLevel, cap: JlptLevel): boolean => compareLevels(level, cap) <= 0;

export const fail = (check: string, message: string): Failure => ({ check, message });
