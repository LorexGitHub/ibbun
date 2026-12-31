import type { Token } from "../../schema.ts";

export type MatcherToken = { lemma?: string; endsWith?: string; partOfSpeech?: string[]; conjugationForm?: string };

export type MatcherGap = { gap: number };

export type MatcherPattern = [MatcherToken, ...(MatcherToken | MatcherGap)[]];

export type MatcherRule = { pattern: MatcherPattern; or?: MatcherPattern[] | undefined };

export type Span = { start: number; end: number };

const isVoicedTe = (token: Token, before: Token | undefined): boolean =>
  token.lemma === "で" && token.partOfSpeech[1] === "接続助詞" && before?.conjugationForm?.endsWith("音便") === true;

const lemmaMatches = ({ lemma }: MatcherToken, token: Token, before: Token | undefined): boolean =>
  lemma === undefined || lemma === token.lemma || (lemma === "て" && isVoicedTe(token, before));

const tokenMatches = (step: MatcherToken, token: Token, before: Token | undefined): boolean =>
  lemmaMatches(step, token, before) &&
  (step.endsWith === undefined || token.surface.endsWith(step.endsWith) || token.lemma.endsWith(step.endsWith)) &&
  (step.conjugationForm === undefined || step.conjugationForm === token.conjugationForm) &&
  step.partOfSpeech?.every((part, i) => token.partOfSpeech[i] === part) !== false;

type Matched = { step: MatcherToken; token: Token };

const matchFrom = (pattern: MatcherPattern, p: number, tokens: readonly Token[], i: number): Matched[] | null => {
  const step = pattern[p];
  if (step === undefined) return [];
  if ("gap" in step) return matchAfterGap(pattern, p, step.gap, tokens, i);
  const token = tokens[i];
  const rest = token !== undefined && tokenMatches(step, token, tokens[i - 1]) ? matchFrom(pattern, p + 1, tokens, i + 1) : null;
  return rest && [{ step, token: token! }, ...rest];
};

const matchAfterGap = (pattern: MatcherPattern, p: number, gap: number, tokens: readonly Token[], i: number): Matched[] | null => {
  for (let skip = 0; skip <= gap; skip++) {
    const rest = matchFrom(pattern, p + 1, tokens, i + skip);
    if (rest) return rest;
  }
  return null;
};

export const patternsOf = (rule: MatcherRule): MatcherPattern[] => [rule.pattern, ...(rule.or ? rule.or : [])];

const matches = (rule: MatcherRule, tokens: readonly Token[]): Matched[][] =>
  tokens.flatMap((_, i) => {
    const found = patternsOf(rule).map((pattern) => matchFrom(pattern, 0, tokens, i)).find((match) => match !== null);
    return found ? [found] : [];
  });

export const matchRule = (rule: MatcherRule, tokens: readonly Token[]): Span[] =>
  matches(rule, tokens).map((match) => ({ start: match[0]!.token.start, end: match.at(-1)!.token.end }));

const namesItsWord = ({ lemma, endsWith }: MatcherToken): boolean => lemma !== undefined || endsWith !== undefined;

export const ownTokens = (rule: MatcherRule, tokens: readonly Token[]): Token[] =>
  matches(rule, tokens).flatMap((match) => match.filter(({ step }) => namesItsWord(step)).map(({ token }) => token));
