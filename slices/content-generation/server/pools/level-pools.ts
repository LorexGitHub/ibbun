import { checkWithinReach, matchRule, matcherRuleSchema, type Authoring, type MatcherRule, type Row } from "@ibbun/content-graph/authoring";
import { currentLevel } from "@ibbun/content-graph/levels";
import type { Llm } from "@ibbun/llm";
import type { Nlp } from "@ibbun/nlp";
import { compareLevels, type JlptLevel } from "@ibbun/shared";
import type { PointPool, PointPools } from "../../kinds/batch-text/prompt/index.ts";
import { parseStrict } from "../../parse.ts";
import { wordsBeside } from "./own-tokens.ts";
import { writePool, type PointFacts } from "./write-pool.ts";

const CONCURRENCY = 6;
const visible = { approval: "approved", retired: false } as const;

export type PoolDeps = { a: Authoring; nlp: Nlp; llm: Llm };
export type LevelPools = { pools: PointPools; studyable: number; refused: string[]; costUsd: number };
type Studyable = { key: string; rule: MatcherRule; facts: PointFacts };
type Token = Row<"sentence">["tokens"][number];

export const storedTokens = async (nlp: Nlp, text: string): Promise<Token[]> => {
  let start = 0;
  return (await nlp.tokenize(text)).map((token) => {
    const stored = { surface: token.surface, reading: token.reading, lemma: token.lemma, partOfSpeech: [...token.partOfSpeech], conjugationForm: token.conjugation ? token.conjugation.form : null, start, end: start + token.surface.length };
    start = stored.end;
    return stored;
  });
};

const linkedWord = async (a: Authoring, lemma: string) => {
  const forms = await a.rows("wordForm", { text: lemma, ...visible });
  const found = forms.length ? forms : await a.rows("wordReading", { text: lemma, ...visible });
  const words = await Promise.all([...new Set(found.map((row) => row.wordId))].map(async (id) => ({ id, level: currentLevel(await a.rows("levelCandidate", { studyItemId: id })) })));
  const levelled = words.flatMap((w) => (w.level ? [{ id: w.id, level: w.level }] : [])).sort((x, y) => compareLevels(x.level, y.level));
  return levelled[0] ?? words[0] ?? null;
};

const exampleCheck = ({ a, nlp }: PoolDeps, level: JlptLevel, rule: MatcherRule) => async (text: string) => {
  const tokens = await storedTokens(nlp, text);
  const linked = await Promise.all(wordsBeside(rule, tokens).map(async (token) => ({ ...token, word: await linkedWord(a, token.lemma) })));
  const reach = checkWithinReach([{ text, translationEn: null, tokens: linked, grammar: [] }], [], level, new Set());
  return [...(matchRule(rule, tokens).length ? [] : ["does not use the Grammar Point with the spelling and form of the Sentences you were shown"]), ...reach.map((failure) => failure.message)];
};

const studyablePoint = async (a: Authoring, id: string, level: JlptLevel): Promise<Studyable[]> => {
  const [item] = await a.rows("studyItem", { id, type: "grammar_point", ...visible });
  if (!item || currentLevel(await a.rows("levelCandidate", { studyItemId: id })) !== level) return [];
  const [point] = await a.rows("grammarPoint", { studyItemId: id });
  const examples = await a.rows("example", { studyItemId: id, ...visible });
  const [sourceKey] = await a.rows("sourceKey", { recordId: id });
  if (!point || !sourceKey || !examples.length) return [];
  const sources = await Promise.all(examples.map(async (e) => (await a.rows("sentence", { id: e.sentenceId }))[0]!.text));
  const facts = { title: point.title, formation: point.formation, meaning: point.meaning, notes: point.notes, sources };
  return [{ key: `${sourceKey.dataset}:${sourceKey.upstreamKey}`, rule: parseStrict(matcherRuleSchema, point.matcherRule, `Matcher Rule of ${point.title}`), facts }];
};

const studyablePoints = async (a: Authoring, level: JlptLevel): Promise<Studyable[]> => {
  const candidates = await a.rows("levelCandidate", { level, retired: false });
  const points = await Promise.all([...new Set(candidates.map((c) => c.studyItemId))].map((id) => studyablePoint(a, id, level)));
  return points.flat().sort((x, y) => x.key.localeCompare(y.key, "en", { numeric: true }));
};

export const writeLevelPools = async (deps: PoolDeps, level: JlptLevel, written: PointPools, limit = Infinity): Promise<LevelPools> => {
  const all = await studyablePoints(deps.a, level);
  const pools = new Map<string, PointPool>(Object.entries(written));
  const used = new Set([...pools.values()].flatMap((pool) => pool.examples));
  const missing = all.filter(({ key }) => !pools.has(key)).slice(0, limit);
  const refused: string[] = [];
  let costUsd = 0;
  let next = 0;
  const write = async ({ key, rule, facts }: Studyable) => {
    try {
      const result = await writePool(deps.llm, facts, exampleCheck(deps, level, rule), used, level);
      costUsd += result.costUsd;
      if (result.pool) pools.set(key, result.pool);
      else refused.push(`${key} ${facts.title}: ${result.failures.join("; ")}`);
    } catch (error) {
      refused.push(`${key} ${facts.title}: ${String(error)}`);
    }
  };
  const worker = async () => {
    for (let i = next++; i < missing.length; i = next++) await write(missing[i]!);
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const sorted = Object.fromEntries(all.flatMap(({ key }) => (pools.has(key) ? [[key, pools.get(key)!]] : [])));
  return { pools: sorted, studyable: all.length, refused, costUsd };
};
