import { matchRule, type MatcherRule } from "./matcher.ts";
import { fail, isContent, withinLevel, type CheckedSentence, type Failure, type Level } from "./types.ts";

/** A Grammar Point a Learner-aware text is asked to use (docs/batch-text.md#automatic-checks). Words and Kanji are dictionary data, not required items (ADR 0023). */
export type TextItem = { type: "grammar_point"; id: string; rule: MatcherRule; /** How a failure names the point to the generator; the ID when absent. */ title?: string };

/** Inclusive character bounds for the whole text. */
export type LengthRange = { min: number; max: number };

/** The Grammar Point IDs the Learner Knows (any source, `manual` included). Lookups never add to or remove from it. */
export type KnownSet = ReadonlySet<string>;

const atOrBelow = (level: Level, cap: Level): boolean => level !== null && (cap === null || withinLevel(level, cap));

const appears = (item: TextItem, sentences: readonly CheckedSentence[]): boolean => sentences.some((s) => matchRule(item.rule, s.tokens).length > 0);

/** Every batch Grammar Point appears, except those the Learner already Knows. */
export const checkBatchItemsAppear = (sentences: readonly CheckedSentence[], batch: readonly TextItem[], known: KnownSet): Failure[] =>
  batch
    .filter((item) => !known.has(item.id) && !appears(item, sentences))
    .map((item) => fail("batch-item", `The batch grammar point ${item.title || item.id} does not appear. Use it.`));

const levelName = (level: Level): string => (level === null ? "Unlevelled" : level);

const wordReason = (level: Level, cap: Level): string =>
  level === null ? `Unlevelled, so it is not within the text's level${cap === null ? "" : ` ${cap}`}` : `${level}, above the text's level ${cap}`;

/**
 * Every Word is levelled at or below `cap` (any level when `cap` is null, for an Unlevelled text), whatever the Learner
 * Knows. Every Grammar Point other than the `exempt` ones is Known, or levelled at or below `cap`. Only content tokens
 * count: no particles, auxiliaries, symbols, proper nouns or numbers.
 */
export const checkWithinReach = (sentences: readonly CheckedSentence[], exempt: readonly TextItem[], cap: Level, known: KnownSet): Failure[] => {
  const skip = new Set(exempt.map((item) => item.id));
  const words = sentences.flatMap((s) => s.tokens.filter(isContent).flatMap((t) => (t.word ? [{ ...t.word, name: t.surface }] : [])));
  const grammar = sentences.flatMap((s) => s.grammar.map((g) => ({ ...g, name: g.id })));
  const unique = (items: readonly { id: string; level: Level; name: string }[]) => [...new Map(items.map((item) => [item.id, item])).values()];
  return [
    ...unique(words.filter((word) => !atOrBelow(word.level, cap))).map((word) => fail("out-of-reach", `「${word.name}」 is ${wordReason(word.level, cap)}. Replace it.`)),
    ...unique(grammar.filter((point) => !skip.has(point.id) && !known.has(point.id) && !atOrBelow(point.level, cap))).map((point) =>
      fail("out-of-reach", `「${point.name}」 is ${levelName(point.level)} and not Known to the Learner. Replace it.`),
    ),
  ];
};

/** At least half of the given Grammar Points appear (earlier ones for Batch Texts, the weakest Known ones for Practice Texts). */
export const checkHalfUsed = (sentences: readonly CheckedSentence[], given: readonly TextItem[]): Failure[] => {
  const missing = given.filter((item) => !appears(item, sentences));
  const used = given.length - missing.length;
  const names = missing.map((item) => `「${item.title || item.id}」`).join("、");
  return used * 2 >= given.length
    ? []
    : [fail("reuse", `Only ${used} of the ${given.length} given items appear; use at least half. Missing: ${names}.`)];
};

/** The whole text is within its target length range. */
export const checkTextLength = (sentences: readonly CheckedSentence[], range: LengthRange): Failure[] => {
  const length = sentences.reduce((sum, s) => sum + [...s.text].length, 0);
  return length >= range.min && length <= range.max
    ? []
    : [fail("length", `${length} characters; aim for ${range.min}–${range.max}.`)];
};

export type BatchTextInput = {
  sentences: readonly CheckedSentence[];
  /** The batch's JLPT Level, or null for an Unlevelled batch. */
  level: Level;
  batch: readonly TextItem[];
  earlier: readonly TextItem[];
  known: KnownSet;
  length: LengthRange;
};

/** Batch Text checks, in place of Sentence checks 3 and 4. */
export const checkBatchText = (input: BatchTextInput): Failure[] => [
  ...checkBatchItemsAppear(input.sentences, input.batch, input.known),
  ...checkWithinReach(input.sentences, input.batch, input.level, input.known),
  ...checkHalfUsed(input.sentences, input.earlier),
  ...checkTextLength(input.sentences, input.length),
];

export type PracticeTextInput = {
  sentences: readonly CheckedSentence[];
  level: Level;
  /** The Learner's weakest Known Grammar Points of the level that the generator was given. */
  weakest: readonly TextItem[];
  known: KnownSet;
  length: LengthRange;
};

/** Practice Text checks (docs/listening.md#content-rules): within reach, half the weakest items, length. */
export const checkPracticeText = (input: PracticeTextInput): Failure[] => [
  ...checkWithinReach(input.sentences, [], input.level, input.known),
  ...checkHalfUsed(input.sentences, input.weakest),
  ...checkTextLength(input.sentences, input.length),
];
