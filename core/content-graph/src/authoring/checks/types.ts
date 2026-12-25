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

// why: Sudachi tags いる, 行く or ない 非自立可能 wherever they stand, so only the token before shows a helper use
const isHelper = (token: Token, before: Token | undefined): boolean => {
  if (token.partOfSpeech[1] !== "非自立可能" || !before) return false;
  if (before.partOfSpeech[1] === "接続助詞" && (before.lemma === "て" || before.lemma === "で")) return true;
  return token.lemma === "ない" && (before.lemma === "で" || before.conjugationForm?.startsWith("連用形") === true);
};

export const contentTokens = <T extends Token>(tokens: readonly T[]): T[] =>
  tokens.filter((token, i) => isContent(token) && !isHelper(token, tokens.slice(0, i).findLast((t) => t.partOfSpeech[1] !== "係助詞")));

export const withinLevel = (level: JlptLevel, cap: JlptLevel): boolean => compareLevels(level, cap) <= 0;

export const fail = (check: string, message: string): Failure => ({ check, message });
