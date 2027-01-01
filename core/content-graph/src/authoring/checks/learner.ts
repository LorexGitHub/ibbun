import { checkBlindSpots, type BlindSpot } from "./blind-spots.ts";
import { matchRule, ownTokens, type MatcherRule } from "./matcher.ts";
import { compareLevels } from "@ibbun/shared";
import type { Token } from "../../schema.ts";
import { contentTokens, fail, withinLevel, type CheckedSentence, type Failure, type Level, type LinkedToken, type LinkedWord } from "./types.ts";

export type TextItem = { type: "grammar_point"; id: string; rule: MatcherRule; title?: string };

export type LengthRange = { min: number; max: number };

export type KnownSet = ReadonlySet<string>;

const atOrBelow = (level: Level, cap: Level): boolean => level !== null && (cap === null || withinLevel(level, cap));

const appears = (item: TextItem, sentences: readonly CheckedSentence[]): boolean => sentences.some((s) => matchRule(item.rule, s.tokens).length > 0);

export const checkBatchItemsAppear = (sentences: readonly CheckedSentence[], batch: readonly TextItem[], known: KnownSet): Failure[] =>
  batch
    .filter((item) => !known.has(item.id) && !appears(item, sentences))
    .map((item) => fail("batch-item", `The batch grammar point ${item.title || item.id} does not appear. Use it.`));

const levelName = (level: Level): string => (level === null ? "Unlevelled" : level);

const wordReason = (level: Level, cap: Level): string =>
  level === null ? `Unlevelled, so it is not within the text's level${cap === null ? "" : ` ${cap}`}` : `${level}, above the text's level ${cap}`;

export type StoryWords = { themeWords: readonly { text: string }[]; names: readonly { text: string }[] };

const DIFFICULT_WORDS = 8;
const STRETCH_WORDS = 6;
const WORDS_OVER_TARGET = 3;
const STRETCH_LEVELS = 2;
const UNLEVELLED_FROM: Level = "N3";

const tokensWriting = (text: string, { text: whole, tokens }: CheckedSentence): LinkedToken[] => {
  const found: LinkedToken[] = [];
  for (let start = whole.indexOf(text); start !== -1; start = whole.indexOf(text, start + text.length)) {
    const end = start + text.length;
    found.push(...tokens.filter((token) => token.start >= start && token.end <= end));
  }
  return found;
};

const isDifficult = (text: string, sentences: readonly CheckedSentence[], cap: Level): boolean =>
  sentences.some((s) => contentTokens(tokensWriting(text, s)).some(({ word }) => !word || !atOrBelow(word.level, cap)));

const stretchRoom = ({ themeWords }: StoryWords, sentences: readonly CheckedSentence[], cap: Level): number =>
  Math.min(STRETCH_WORDS, DIFFICULT_WORDS - themeWords.filter(({ text }) => isDifficult(text, sentences, cap)).length);

const hardness = (level: Level): number => (level === null ? Infinity : compareLevels(level, "N5"));

const mayStretch = (level: Level, cap: Level): boolean =>
  level === null ? cap === null || compareLevels(cap, UNLEVELLED_FROM) >= 0 : cap !== null && compareLevels(level, cap) <= STRETCH_LEVELS;

const stretchWords = (words: readonly LinkedWord[], cap: Level, target: number): Set<string> => {
  const near = words.filter(({ level }) => mayStretch(level, cap));
  const kept = near.length <= target + WORDS_OVER_TARGET ? near : near.sort((x, y) => hardness(x.level) - hardness(y.level)).slice(0, target);
  return new Set(kept.map((word) => word.id));
};

export const checkWithinReach = (
  sentences: readonly CheckedSentence[],
  exempt: readonly TextItem[],
  cap: Level,
  known: KnownSet,
  story?: StoryWords,
): Failure[] => {
  const skip = new Set(exempt.map((item) => item.id));
  const written = story ? [...story.themeWords, ...story.names] : [];
  const words = sentences.flatMap((s) => {
    const own = new Set<Token>([...exempt.flatMap((item) => ownTokens(item.rule, s.tokens)), ...written.flatMap(({ text }) => tokensWriting(text, s))]);
    return contentTokens(s.tokens).flatMap((t) => (t.word && !own.has(t) ? [{ ...t.word, name: t.surface }] : []));
  });
  const grammar = sentences.flatMap((s) => s.grammar.map((g) => ({ ...g, name: g.id })));
  const unique = (items: readonly { id: string; level: Level; name: string }[]) => [...new Map(items.map((item) => [item.id, item])).values()];
  const above = unique(words.filter((word) => !atOrBelow(word.level, cap)));
  const allowed = story ? stretchWords(above, cap, stretchRoom(story, sentences, cap)) : new Set<string>();
  return [
    ...above.filter((word) => !allowed.has(word.id)).map((word) => fail("out-of-reach", `「${word.name}」 is ${wordReason(word.level, cap)}. Replace it.`)),
    ...unique(grammar.filter((point) => !skip.has(point.id) && !known.has(point.id) && !atOrBelow(point.level, cap))).map((point) =>
      fail("out-of-reach", `「${point.name}」 is ${levelName(point.level)} and not Known to the Learner. Replace it.`),
    ),
  ];
};

export const checkHalfUsed = (sentences: readonly CheckedSentence[], given: readonly TextItem[]): Failure[] => {
  const missing = given.filter((item) => !appears(item, sentences));
  const used = given.length - missing.length;
  const names = missing.map((item) => `「${item.title || item.id}」`).join("、");
  return used * 2 >= given.length
    ? []
    : [fail("reuse", `Only ${used} of the ${given.length} given items appear; use at least half. Missing: ${names}.`)];
};

export const checkTextLength = (sentences: readonly CheckedSentence[], range: LengthRange): Failure[] => {
  const length = sentences.reduce((sum, s) => sum + [...s.text].length, 0);
  return length >= range.min && length <= range.max
    ? []
    : [fail("length", `${length} characters; aim for ${range.min}–${range.max}.`)];
};

export type BatchTextInput = {
  sentences: readonly CheckedSentence[];
  level: Level;
  batch: readonly TextItem[];
  earlier: readonly TextItem[];
  known: KnownSet;
  length: LengthRange;
  blindSpots: readonly BlindSpot[];
} & Partial<StoryWords>;

export const checkBatchText = ({ themeWords = [], names = [], ...input }: BatchTextInput): Failure[] => [
  ...checkBatchItemsAppear(input.sentences, input.batch, input.known),
  ...checkWithinReach(input.sentences, [...input.batch, ...input.earlier], input.level, input.known, { themeWords, names }),
  ...checkBlindSpots(input.sentences, input.blindSpots, input.known, input.batch),
  ...checkHalfUsed(input.sentences, input.earlier),
  ...checkTextLength(input.sentences, input.length),
];

export type PracticeTextInput = {
  sentences: readonly CheckedSentence[];
  level: Level;
  weakest: readonly TextItem[];
  known: KnownSet;
  length: LengthRange;
};

export const checkPracticeText = (input: PracticeTextInput): Failure[] => [
  ...checkWithinReach(input.sentences, input.weakest, input.level, input.known),
  ...checkHalfUsed(input.sentences, input.weakest),
  ...checkTextLength(input.sentences, input.length),
];
