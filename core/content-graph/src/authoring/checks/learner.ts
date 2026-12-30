import { checkBlindSpots, type BlindSpot } from "./blind-spots.ts";
import { matchRule, ownTokens, type MatcherRule } from "./matcher.ts";
import { contentTokens, fail, withinLevel, type CheckedSentence, type Failure, type Level } from "./types.ts";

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

export const checkWithinReach = (sentences: readonly CheckedSentence[], exempt: readonly TextItem[], cap: Level, known: KnownSet): Failure[] => {
  const skip = new Set(exempt.map((item) => item.id));
  const words = sentences.flatMap((s) => {
    const own = new Set(exempt.flatMap((item) => ownTokens(item.rule, s.tokens)));
    return contentTokens(s.tokens).flatMap((t) => (t.word && !own.has(t) ? [{ ...t.word, name: t.surface }] : []));
  });
  const grammar = sentences.flatMap((s) => s.grammar.map((g) => ({ ...g, name: g.id })));
  const unique = (items: readonly { id: string; level: Level; name: string }[]) => [...new Map(items.map((item) => [item.id, item])).values()];
  return [
    ...unique(words.filter((word) => !atOrBelow(word.level, cap))).map((word) => fail("out-of-reach", `「${word.name}」 is ${wordReason(word.level, cap)}. Replace it.`)),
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
};

export const checkBatchText = (input: BatchTextInput): Failure[] => [
  ...checkBatchItemsAppear(input.sentences, input.batch, input.known),
  ...checkWithinReach(input.sentences, [...input.batch, ...input.earlier], input.level, input.known),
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
