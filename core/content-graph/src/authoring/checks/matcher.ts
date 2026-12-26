import type { Token } from "../../schema.ts";

export type MatcherToken = { lemma?: string; endsWith?: string; partOfSpeech?: string[]; conjugationForm?: string };

export type MatcherGap = { gap: number };

export type MatcherPattern = [MatcherToken, ...(MatcherToken | MatcherGap)[]];

export type MatcherRule = { pattern: MatcherPattern; or?: MatcherPattern[] | undefined };

export type Span = { start: number; end: number };

const tokenMatches = (step: MatcherToken, token: Token): boolean =>
  (step.lemma === undefined || step.lemma === token.lemma) &&
  (step.endsWith === undefined || token.surface.endsWith(step.endsWith) || token.lemma.endsWith(step.endsWith)) &&
  (step.conjugationForm === undefined || step.conjugationForm === token.conjugationForm) &&
  step.partOfSpeech?.every((part, i) => token.partOfSpeech[i] === part) !== false;

const matchFrom = (pattern: MatcherPattern, p: number, tokens: readonly Token[], i: number): number => {
  const step = pattern[p];
  if (step === undefined) return i;
  if ("gap" in step) return matchAfterGap(pattern, p, step.gap, tokens, i);
  const token = tokens[i];
  return token !== undefined && tokenMatches(step, token) ? matchFrom(pattern, p + 1, tokens, i + 1) : -1;
};

const matchAfterGap = (pattern: MatcherPattern, p: number, gap: number, tokens: readonly Token[], i: number): number => {
  for (let skip = 0; skip <= gap; skip++) {
    const end = matchFrom(pattern, p + 1, tokens, i + skip);
    if (end !== -1) return end;
  }
  return -1;
};

export const patternsOf = (rule: MatcherRule): MatcherPattern[] => [rule.pattern, ...(rule.or ? rule.or : [])];

export const matchRule = (rule: MatcherRule, tokens: readonly Token[]): Span[] =>
  tokens.flatMap((first, i) => {
    const end = patternsOf(rule).map((pattern) => matchFrom(pattern, 0, tokens, i)).find((found) => found !== -1);
    return end === undefined ? [] : [{ start: first.start, end: tokens[end - 1]!.end }];
  });
