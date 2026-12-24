import { matchRule, type MatcherRule, type Row } from "@ibbun/content-graph/authoring";

type Token = Row<"sentence">["tokens"][number];

const isHelperNai = (token: Token) => token.lemma === "ない" && token.partOfSpeech[1] === "非自立可能";

export const wordsBeside = (rule: MatcherRule, tokens: readonly Token[]): Token[] => {
  const named = new Set(rule.pattern.flatMap((step) => ("lemma" in step && step.lemma ? [step.lemma] : [])));
  // why: a rule with a gap spans words that are not the Grammar Point, so only its named lemmas are its own
  const spans = rule.pattern.some((step) => "gap" in step) ? [] : matchRule(rule, tokens);
  return tokens.filter((token) => !named.has(token.lemma) && !isHelperNai(token) && !spans.some((span) => token.start >= span.start && token.end <= span.end));
};
