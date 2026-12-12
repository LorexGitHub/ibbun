import { JLPT_LEVELS, type JlptLevel, type StudyItemId } from "@ibbun/shared";
import { isKana, isRomaji, toHiragana } from "wanakana";
import type { Graph } from "./graph.ts";
import { currentLevel } from "./levels/levels.ts";
import { creditsOf, licensing, recordProvenance, type Attribution, type CreditsEntry } from "./licensing.ts";
import type { Approval, ComprehensionQuestion, GrammarForm, StudyItemType, Token } from "./schema.ts";

export type BrowsableType = StudyItemType;

/** One line of a level list or a search result. */
export type StudyItemSummary = {
  id: StudyItemId;
  type: BrowsableType;
  level: JlptLevel | null;
  label: string;
  reading: string | null;
  meaning: string | null;
};

/** A Word as dictionary data (ADR 0019): what a text shows as its gloss. A Word is never Learned, Reviewed or Known. */
export type DictionaryWord = {
  id: StudyItemId;
  level: JlptLevel | null;
  usuallyKana: boolean;
  forms: { id: string; text: string }[];
  readings: { id: string; text: string }[];
  senses: { id: string; partsOfSpeech: string[]; glosses: string[] }[];
};

export type GrammarPoint = {
  id: StudyItemId;
  level: JlptLevel | null;
  type: "grammar_point";
  title: string;
  forms: GrammarForm[];
  formation: string[];
  register: "casual" | "neutral" | "polite" | "formal";
  meaning: string;
  japaneseExplanation: string | null;
  notes: string | null;
};

export type StudyItem = GrammarPoint;

export type Sentence = {
  id: string;
  text: string;
  translationEn: string | null;
  tokens: Token[];
  attribution: Attribution;
};

export type Example = {
  id: string;
  sentence: Sentence;
  target: { start: number; end: number };
  targetSenseId: string | null;
  hint: string | null;
  comprehensionQuestion: ComprehensionQuestion | null;
  accepted: { id: string; written: string; reading: string | null }[];
  alternates: { id: string; written: string; message: string | null }[];
  knownWrong: { id: string; written: string; message: string | null }[];
  attribution: Attribution;
};

export type StudyItemLink = { kind: "relates_to"; relation: "see_also" | "contrast"; comparison: string | null; grammarPoint: StudyItemSummary };

/** What a Browse page shows: the Study Item, its Examples and its links, and the Attribution the item's own records owe. */
export type StudyItemPage = { item: StudyItem; examples: Example[]; links: StudyItemLink[]; attribution: Attribution };

/** A Word a Sentence uses, and where: `start` and `end` index into the Sentence text. */
export type SentenceWord = { wordId: StudyItemId; start: number; end: number };

/** A Grammar Point a Sentence demonstrates, and where: `start` and `end` index into the Sentence text. */
export type SentenceGrammarPoint = { grammarPointId: StudyItemId; start: number; end: number };

/** A Reading Passage as read: its visible Sentences in order, each with the Words and Grammar Points linked to it. */
export type ReadingPassage = {
  id: string;
  title: string;
  form: "prose" | "dialogue";
  /** A dialogue's comprehension questions, which belong to the passage, not to an Example. */
  questions: ComprehensionQuestion[];
  /** `speaker` is who says the line in a dialogue, null in prose. */
  sentences: (Sentence & { speaker: "男" | "女" | null; words: SentenceWord[]; grammarPoints: SentenceGrammarPoint[] })[];
  attribution: Attribution;
};

/** What the Learning Path orders and locks by (docs/learning-path.md): one visible Grammar Point's level and facts. */
export type PathItem = {
  id: StudyItemId;
  type: StudyItemType;
  level: JlptLevel | null;
  /** No approved Example yet, or no approved Japanese Explanation (ADR 0022). */
  suspended: boolean;
  /** The other Grammar Points its approved Examples demonstrate. */
  demonstrates: StudyItemId[];
};

/** Reads of approved, non-retired Content Graph records with overrides applied. */
export interface ContentGraph {
  studyItem(id: StudyItemId): Promise<StudyItemPage | null>;
  /** One approved, non-retired Reading Passage with its approved Sentences in order, or null. */
  readingPassage(id: string): Promise<ReadingPassage | null>;
  /** One visible Word as dictionary data, or null. */
  word(id: StudyItemId): Promise<DictionaryWord | null>;
  /** The visible Word that supersedes a Retired Word (docs/import-pipeline.md#key-gone-deletion-or-merge), or null. */
  successorOf(id: StudyItemId): Promise<StudyItemId | null>;
  /** Visible Study Items of one type whose current JLPT Level is `level`. */
  levelList(level: JlptLevel, type: BrowsableType): Promise<StudyItemSummary[]>;
  /** Of `ids`, the visible Study Items whose current JLPT Level is `level`, in the order given. */
  atLevel(ids: readonly StudyItemId[], level: JlptLevel): Promise<StudyItemId[]>;
  /** By written form, reading or meaning (a Grammar Point: title, meaning or any form). Exact matches first, then prefix matches, then the rest. `type` keeps to one type, so the limit is spent on it. */
  search(query: string, options?: { limit?: number; type?: BrowsableType }): Promise<StudyItemSummary[]>;
  /** The Credits page: every source with its licence, link and live version. */
  credits(): Promise<CreditsEntry[]>;
  /** The visible Grammar Points `learning-path` can offer. */
  pathItems(): Promise<PathItem[]>;
}

export const DEFAULT_SEARCH_LIMIT = 50;

type Lifecycle = { approval: Approval; retired: boolean };
type Row<K extends keyof Graph> = Graph[K][number];

const visible = (row: Lifecycle) => row.approval === "approved" && !row.retired;
const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id, "en");
const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;
const present = <T>(value: T | null | undefined): value is T => value != null;

/** What a query is searched as: itself, and its kana too when it is romaji, so "taberu" finds 食べる. */
export const searchTerms = (query: string): string[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const kana = toHiragana(q);
  return isRomaji(q) && isKana(kana) ? [q, kana] : [q];
};

/** Exact 0, prefix 1, anywhere 2; null when `text` does not match. */
export const matchTier = (text: string, query: string): number | null => {
  const t = text.toLowerCase();
  if (t === query) return 0;
  if (t.startsWith(query)) return 1;
  return t.includes(query) ? 2 : null;
};

/** The rows a read works over, with the newest active override of each field folded in by `current`. */
type Ctx = {
  graph: Graph;
  overrides: Map<string, Record<string, unknown>>;
  overrideIds: Map<string, string[]>;
  items: Map<string, Row<"studyItem">>;
  words: Map<string, Row<"word">>;
  licensing: ReturnType<typeof licensing>;
  /** Per table and column, the rows by that column's value, built on first use by `where`. */
  indexes: Map<object, Map<PropertyKey, Map<unknown, object[]>>>;
};

const context = (graph: Graph, links: Map<string, string>): Ctx => {
  const overrides = new Map<string, Record<string, unknown>>();
  const overrideIds = new Map<string, string[]>();
  for (const o of graph.override.filter((o) => visible(o) && o.state === "active").sort(byId)) {
    overrides.set(o.recordId, { ...overrides.get(o.recordId), [o.field]: o.value });
    overrideIds.set(o.recordId, [...(overrideIds.get(o.recordId) || []), o.id]);
  }
  const items = new Map(graph.studyItem.filter(visible).map((s) => [s.id, s]));
  const words = new Map(graph.word.filter(visible).map((w) => [w.id, w]));
  return { graph, overrides, overrideIds, items, words, licensing: licensing(graph, links), indexes: new Map() };
};

/** The rows of a table whose `key` is `value`, in table order. A dictionary is too long to scan once per Study Item. */
const where = <R extends object, K extends keyof R>(ctx: Ctx, rows: R[], key: K, value: R[K]): R[] => {
  if (!ctx.indexes.has(rows)) ctx.indexes.set(rows, new Map());
  const byColumn = ctx.indexes.get(rows)!;
  if (!byColumn.has(key)) {
    const byValue = new Map<unknown, R[]>();
    for (const row of rows) byValue.set(row[key], [...(byValue.get(row[key]) || []), row]);
    byColumn.set(key, byValue);
  }
  return (byColumn.get(key)!.get(value) || []) as R[];
};

/** The Attribution of records as shown: each record plus the active overrides applied to it. */
const attributionOf = (ctx: Ctx, recordIds: string[]): Attribution =>
  ctx.licensing.attributionOf(recordIds.flatMap((id) => [id, ...(ctx.overrideIds.get(id) || [])]));

const current = <T extends object>(ctx: Ctx, row: T, recordId: string): T => ({ ...row, ...ctx.overrides.get(recordId) });

const levelOf = (ctx: Ctx, id: string): JlptLevel | null => currentLevel(where(ctx, ctx.graph.levelCandidate, "studyItemId", id));

/** The newest visible Japanese Explanation that `matches`. */
const explanationRow = (ctx: Ctx, matches: (e: Row<"japaneseExplanation">) => boolean) =>
  ctx.graph.japaneseExplanation.filter((e) => visible(e) && matches(e)).sort(byId).at(-1);

const explanation = (ctx: Ctx, matches: (e: Row<"japaneseExplanation">) => boolean) => {
  const newest = explanationRow(ctx, matches);
  return newest ? current(ctx, newest, newest.id).text : null;
};

const subEntries = <R extends Lifecycle & { id: string; wordId: string; position: number }>(ctx: Ctx, rows: R[], wordId: string) =>
  where(ctx, rows, "wordId", wordId).filter(visible).sort(byPosition).map((r) => current(ctx, r, r.id));

/** The form a Learner is shown: the first written form, or the reading for a word JMdict marks usually-kana. */
export const headword = (w: Pick<DictionaryWord, "forms" | "readings" | "usuallyKana">): string =>
  (w.usuallyKana ? null : w.forms[0]?.text) ?? w.readings[0]?.text ?? "";

const dictionaryWordOf = (ctx: Ctx, id: string): DictionaryWord | null => {
  const row = ctx.words.get(id);
  if (!row) return null;
  return {
    id: id as StudyItemId,
    level: levelOf(ctx, id),
    usuallyKana: row.usuallyKana,
    forms: subEntries(ctx, ctx.graph.wordForm, id).map(({ id, text }) => ({ id, text })),
    readings: subEntries(ctx, ctx.graph.wordReading, id).map(({ id, text }) => ({ id, text })),
    senses: subEntries(ctx, ctx.graph.wordSense, id).map(({ id, partsOfSpeech, glosses }) => ({ id, partsOfSpeech, glosses })),
  };
};

const grammarPointOf = (ctx: Ctx, id: StudyItemId): GrammarPoint | null => {
  const row = ctx.graph.grammarPoint.find((g) => g.studyItemId === id);
  if (!row) return null;
  const { studyItemId: _, matcherRule: __, ...fields } = current(ctx, row, id);
  return { type: "grammar_point", id, level: levelOf(ctx, id), ...fields, japaneseExplanation: explanation(ctx, (e) => e.grammarPointId === id) };
};

const itemOf = (ctx: Ctx, id: string): StudyItem | null => (ctx.items.has(id) ? grammarPointOf(ctx, id as StudyItemId) : null);

const summaryOf = (item: StudyItem | null): StudyItemSummary | null =>
  item && { id: item.id, type: item.type, level: item.level, label: item.title, reading: null, meaning: item.meaning };

const sentenceOf = (ctx: Ctx, id: string): Sentence | null => {
  const row = where(ctx, ctx.graph.sentence, "id", id).find(visible);
  if (!row) return null;
  const s = current(ctx, row, row.id);
  return { id: s.id, text: s.text, translationEn: s.translationEn, tokens: s.tokens, attribution: attributionOf(ctx, [s.id]) };
};

const answersOf = (ctx: Ctx, exampleId: string, kind: Row<"exampleAnswer">["kind"]) =>
  ctx.graph.exampleAnswer
    .filter((a) => a.exampleId === exampleId && a.kind === kind && visible(a))
    .sort(byId)
    .map((a) => current(ctx, a, a.id));

const exampleOf = (ctx: Ctx, row: Row<"example">): Example | null => {
  const e = current(ctx, row, row.id);
  const sentence = sentenceOf(ctx, e.sentenceId);
  return (
    sentence && {
      id: e.id,
      sentence,
      target: { start: e.spanStart, end: e.spanEnd },
      targetSenseId: e.targetSenseId,
      hint: e.hint,
      comprehensionQuestion: e.comprehensionQuestion,
      accepted: answersOf(ctx, e.id, "accepted").map(({ id, written, reading }) => ({ id, written, reading })),
      alternates: answersOf(ctx, e.id, "alternate").map(({ id, written, message }) => ({ id, written, message })),
      knownWrong: answersOf(ctx, e.id, "known_wrong").map(({ id, written, message }) => ({ id, written, message })),
      attribution: attributionOf(ctx, [e.id, sentence.id]),
    }
  );
};

const examplesOf = (ctx: Ctx, id: string): Example[] =>
  ctx.graph.example
    .filter((e) => e.studyItemId === id && visible(e))
    .sort(byId)
    .map((e) => exampleOf(ctx, e))
    .filter(present);

/** Visible links of `rows` that `mine` selects, each turned into a page link, or dropped when its far end is invisible. */
const linked = <R extends Lifecycle & { id: string }>(
  rows: R[],
  mine: (r: R) => boolean,
  order: (a: R, b: R) => number,
  toLink: (r: R) => StudyItemLink | null,
) => rows.filter((r) => mine(r) && visible(r)).sort(order).map(toLink).filter(present);

const linksOf = (ctx: Ctx, g: StudyItem): StudyItemLink[] =>
  linked(ctx.graph.grammarRelatesTo, (l) => l.fromId === g.id, byId, (l) => {
    const grammarPoint = summaryOf(itemOf(ctx, l.toId));
    return grammarPoint && { kind: "relates_to", relation: l.kind, comparison: l.comparison, grammarPoint };
  });

const recordsOf = (ctx: Ctx, g: StudyItem) => [g.id, explanationRow(ctx, (e) => e.grammarPointId === g.id)?.id].filter(present);

/** Must match the `search_text` view in the migration: the contract tests hold the two together. */
const searchTexts = (g: StudyItem) => [g.title, g.meaning, ...g.forms.map((f) => f.text)];

const bestTier = (item: StudyItem, terms: string[]) =>
  Math.min(...searchTexts(item).flatMap((text) => terms.map((term) => matchTier(text, term) ?? Infinity)));

/** Items on a level before those on none, easiest level first. */
export const levelRank = (level: JlptLevel | null) => (level ? JLPT_LEVELS.indexOf(level) : JLPT_LEVELS.length);

type Match = { tier: number; summary: StudyItemSummary };

/** Best match first; within a tier, items on a level before the rest, then the shorter label (水 before お水). */
export const byRank = (a: Match, b: Match) =>
  a.tier - b.tier || levelRank(a.summary.level) - levelRank(b.summary.level) || a.summary.label.length - b.summary.label.length || byId(a.summary, b.summary);

/** Whether an item is of `type`; every item is when no type is asked for. */
const ofType = (type?: BrowsableType) => (item: StudyItem) => !type || item.type === type;

const distinct = (ids: string[]) => [...new Set(ids)].sort() as StudyItemId[];

/** The visible Sentences that the visible rows of `links` point at. */
const sentencesOf = <R extends Lifecycle & { sentenceId: string }>(ctx: Ctx, links: R[]) =>
  new Set(links.filter((r) => visible(r) && sentenceOf(ctx, r.sentenceId)).map((r) => r.sentenceId));

/** Visible Study Items that `rows` link from the given Sentences. */
const linkedFrom = <R extends Lifecycle & { sentenceId: string }>(ctx: Ctx, rows: R[], sentences: Set<string>, end: (r: R) => string) =>
  [...sentences].flatMap((id) => where(ctx, rows, "sentenceId", id as R["sentenceId"])).filter((r) => visible(r) && ctx.items.has(end(r))).map(end);

const exampleSentences = (ctx: Ctx, id: string) => sentencesOf(ctx, where(ctx, ctx.graph.example, "studyItemId", id));

const demonstratedBy = (ctx: Ctx, id: string) =>
  linkedFrom(ctx, ctx.graph.sentenceDemonstratesGrammar, exampleSentences(ctx, id), (l) => l.grammarPointId).filter((g) => g !== id);

const pathItemOf = (ctx: Ctx, row: Row<"studyItem">): PathItem => ({
  id: row.id as StudyItemId,
  type: row.type,
  level: levelOf(ctx, row.id),
  suspended: exampleSentences(ctx, row.id).size === 0 || !explanationRow(ctx, (e) => e.grammarPointId === row.id),
  demonstrates: distinct(demonstratedBy(ctx, row.id)),
});

/** The visible Word a Retired Word is superseded by; the first link by ID if there are several. */
const successorOf = (ctx: Ctx, id: string): StudyItemId | null => {
  const link = ctx.graph.wordSupersededBy.filter((l) => l.retiredWordId === id && visible(l) && ctx.words.has(l.wordId)).sort(byId)[0];
  return (link?.wordId as StudyItemId | undefined) || null;
};

/** The visible Reading Passage with its visible Sentences in order, each with the Words linked to it. */
const readingPassageOf = (ctx: Ctx, id: string): ReadingPassage | null => {
  const row = ctx.graph.readingPassage.find((p) => p.id === id && visible(p));
  if (!row) return null;
  const passage = current(ctx, row, id);
  const sentences = ctx.graph.passageContainsSentence
    .filter((l) => l.passageId === id && visible(l))
    .sort(byPosition)
    .flatMap((l) => {
      const sentence = sentenceOf(ctx, l.sentenceId);
      return sentence ? [{ ...sentence, speaker: l.speaker }] : [];
    })
    .map((sentence) => ({
      ...sentence,
      words: ctx.graph.sentenceUsesWord
        .filter((u) => u.sentenceId === sentence.id && visible(u) && ctx.words.has(u.wordId))
        .map((u) => ({ wordId: u.wordId as StudyItemId, start: u.spanStart, end: u.spanEnd }))
        .sort((a, b) => a.start - b.start),
      grammarPoints: ctx.graph.sentenceDemonstratesGrammar
        .filter((d) => d.sentenceId === sentence.id && visible(d) && ctx.items.has(d.grammarPointId))
        .map((d) => ({ grammarPointId: d.grammarPointId as StudyItemId, start: d.spanStart, end: d.spanEnd }))
        .sort((a, b) => a.start - b.start),
    }));
  return {
    id,
    title: passage.title,
    form: passage.form,
    questions: passage.comprehensionQuestions,
    sentences,
    attribution: attributionOf(ctx, [id, ...sentences.map((s) => s.id)]),
  };
};

/** The pure reads over a set of rows. The fake runs it over its whole graph; Postgres over the rows a read loaded. */
export const reader = (graph: Graph, links: Map<string, string> = recordProvenance(graph)) => {
  const ctx = context(graph, links);
  const visibleItems = () => [...ctx.items.keys()].map((id) => itemOf(ctx, id)).filter(present);
  return {
    studyItem(id: string): StudyItemPage | null {
      const item = itemOf(ctx, id);
      return item && { item, examples: examplesOf(ctx, id), links: linksOf(ctx, item), attribution: attributionOf(ctx, recordsOf(ctx, item)) };
    },

    word: (id: string) => dictionaryWordOf(ctx, id),

    successorOf: (id: string) => successorOf(ctx, id),

    readingPassage: (id: string) => readingPassageOf(ctx, id),

    levelList(level: JlptLevel, type: BrowsableType): StudyItemSummary[] {
      return visibleItems()
        .filter((item) => item.type === type && item.level === level)
        .sort(byId)
        .map(summaryOf)
        .filter(present);
    },

    atLevel(ids: readonly StudyItemId[], level: JlptLevel): StudyItemId[] {
      return ids.filter((id) => itemOf(ctx, id)?.level === level);
    },

    search(query: string, limit = DEFAULT_SEARCH_LIMIT, type?: BrowsableType): StudyItemSummary[] {
      const terms = searchTerms(query);
      return visibleItems()
        .filter(ofType(type))
        .flatMap((item): Match[] => {
          const tier = bestTier(item, terms);
          const summary = summaryOf(item);
          return tier !== Infinity && summary ? [{ tier, summary }] : [];
        })
        .sort(byRank)
        .slice(0, limit)
        .map((m) => m.summary);
    },

    credits(): CreditsEntry[] {
      return creditsOf(graph);
    },

    pathItems(): PathItem[] {
      return [...ctx.items.values()].sort(byId).map((row) => pathItemOf(ctx, row));
    },
  };
};
