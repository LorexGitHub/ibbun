import { randomUUID } from "node:crypto";
import type { JlptLevel } from "@ibbun/shared";
import type { Clock } from "../authoring/authoring.ts";
import { Changed, parseInput } from "../input.ts";
import type { Row, Store } from "../authoring/store.ts";
import type { LevelledTable } from "./schema.ts";

export const PROCESS = "content-graph/levels";
export const VERSION = "1";

type Candidate = Row<"levelCandidate">;
type Lifecycle = { approval: string; retired: boolean };

const visible = (row: Lifecycle) => row.approval === "approved" && !row.retired;
const PRECEDENCE = { editorial: 0, list: 1, derived: 2 } as const;
const HARDNESS: Record<JlptLevel, number> = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };

export const currentLevel = (candidates: readonly Candidate[]): JlptLevel | null => {
  const [best] = candidates
    .filter(visible)
    .sort((a, b) => PRECEDENCE[a.kind] - PRECEDENCE[b.kind] || b.id.localeCompare(a.id, "en"));
  return best ? best.level : null;
};

export const hardest = (levels: readonly JlptLevel[]): JlptLevel | null => [...levels].sort((a, b) => HARDNESS[b] - HARDNESS[a])[0] || null;

export const computedLevel = (words: ReadonlyMap<string, JlptLevel | null>, grammar: readonly (JlptLevel | null)[]) => ({
  level: hardest([...words.values(), ...grammar].filter((l): l is JlptLevel => l !== null)),
  unlevelledWordCount: [...words.values()].filter((l) => l === null).length,
});

export type Changed = { studyItemIds?: readonly string[]; sentenceIds?: readonly string[] };
export type RebuildResult = { full: boolean; changedLevels: number; disagreements: number };

export interface Levels {
  rebuild(changed?: Changed): Promise<RebuildResult>;
}

const defaultClock: Clock = { now: () => new Date(), newId: randomUUID };

const groupBy = <T>(rows: readonly T[], key: (row: T) => string) => {
  const map = new Map<string, T[]>();
  for (const row of rows) map.set(key(row), [...(map.get(key(row)) || []), row]);
  return map;
};

export const levels = (root: Store, clock: Clock = defaultClock): Levels => ({
  rebuild: async (changed) => {
    const parsed = changed === undefined ? undefined : parseInput(Changed, changed, "changed");
    return rebuild(root, clock, parsed);
  },
});

const outdated = async (store: Store) => (await store.rows("levelProcess", { process: PROCESS }))[0]?.version !== VERSION;

const recordVersion = async (store: Store, clock: Clock) => {
  const [state] = await store.rows("levelProcess", { process: PROCESS });
  if (state?.version === VERSION) return;
  const provenanceId = clock.newId();
  await store.insert("provenance", [
    { id: provenanceId, source: { kind: "derived", process: PROCESS, version: VERSION }, licence: "edrdg", author: null, sourceUrl: null, inputs: [] },
  ]);
  if (state) await store.update("levelProcess", { process: PROCESS }, { version: VERSION, provenanceId });
  else await store.insert("levelProcess", [{ process: PROCESS, version: VERSION, provenanceId }]);
};

type Write = (store: Store) => Promise<void>;

const WRITES_PER_STEP = 500;

const flush = async (root: Store, clock: Clock, writes: Write[]) => {
  for (let at = 0; at < writes.length; at += WRITES_PER_STEP) {
    await root.atomically(async (tx) => {
      for (const write of writes.slice(at, at + WRITES_PER_STEP)) await write(tx);
    });
  }
  await root.atomically((tx) => recordVersion(tx, clock));
};

type Ctx = {
  store: Store;
  writes: Write[];
  clock: Clock;
  full: boolean;
  scope: Set<string>;
  live: Set<string>;
  words: Set<string>;
  byItem: Map<string, Candidate[]>;
  cached: Map<string, Row<"computedLevel">>;
  result: RebuildResult;
};

const load = (store: Store) =>
  Promise.all([
    store.rows("studyItem"),
    store.rows("word"),
    store.rows("levelCandidate"),
    store.rows("sentenceUsesWord"),
    store.rows("sentenceDemonstratesGrammar"),
    store.rows("passageContainsSentence"),
    store.rows("readingPassage"),
    store.rows("computedLevel"),
    store.rows("queueEntry", { reason: "level disagreement" }),
  ]);

const context = (
  store: Store,
  clock: Clock,
  full: boolean,
  items: readonly (Lifecycle & { id: string })[],
  words: readonly Row<"word">[],
  candidates: readonly Candidate[],
  cache: readonly Row<"computedLevel">[],
  changedItems: readonly string[],
): Ctx => ({
  store,
  writes: [],
  clock,
  full,
  scope: new Set(full ? items.map((i) => i.id) : changedItems),
  live: new Set(items.filter(visible).map((i) => i.id)),
  words: new Set(words.map((w) => w.id)),
  byItem: groupBy(candidates, (c) => c.studyItemId),
  cached: new Map(cache.map((c) => [c.recordId, c])),
  result: { full, changedLevels: 0, disagreements: 0 },
});

const rebuild = async (store: Store, clock: Clock, changed?: Changed): Promise<RebuildResult> => {
  const full = (await outdated(store)) || !changed;
  const [grammarPoints, words, candidates, usesWord, demonstrates, inPassage, passages, cache, queue] = await load(store);
  const ctx = context(store, clock, full, [...grammarPoints, ...words], words, candidates, cache, changed?.studyItemIds || []);
  await levelStudyItems(ctx, queue);
  const sentenceLevel = levelOfSentences(ctx, usesWord, demonstrates);
  const touched = await levelSentences(ctx, sentenceLevel, [...usesWord, ...demonstrates], changed?.sentenceIds || []);
  await levelPassages(ctx, sentenceLevel, touched, groupBy(inPassage.filter(visible), (l) => l.passageId), passages.map((p) => p.id));
  await flush(store, clock, ctx.writes);
  return ctx.result;
};

const levelOf = (ctx: Ctx, id: string) => (ctx.live.has(id) ? currentLevel(ctx.byItem.get(id) || []) : null);

const write = async (ctx: Ctx, recordId: string, recordTable: LevelledTable, level: JlptLevel | null, unlevelledWordCount: number) => {
  const before = ctx.cached.get(recordId);
  if (before && before.level === level && before.unlevelledWordCount === unlevelledWordCount) return;
  ctx.writes.push((tx) =>
    before ? tx.update("computedLevel", { recordId }, { level, unlevelledWordCount }) : tx.insert("computedLevel", [{ recordId, recordTable, level, unlevelledWordCount }]),
  );
  ctx.cached.set(recordId, { recordId, recordTable, level, unlevelledWordCount });
  if (before?.level !== level) ctx.result.changedLevels++;
};

const levelStudyItem = async (ctx: Ctx, id: string, queued: Set<string>) => {
  const level = levelOf(ctx, id);
  await write(ctx, id, ctx.words.has(id) ? "word" : "study_item", level, 0);
  const lists = (ctx.byItem.get(id) || []).filter((c) => c.kind === "list" && visible(c) && c.level !== level && ctx.live.has(id));
  for (const list of new Set(lists.map((c) => c.level))) {
    const detail = { list, current: level };
    const key = JSON.stringify([id, detail]);
    if (queued.has(key)) continue;
    queued.add(key);
    const entry = { id: ctx.clock.newId(), reason: "level disagreement" as const, recordId: id, importRunId: null, generationRunId: null, generationRequestId: null, detail, resolved: false, at: ctx.clock.now() };
    ctx.writes.push((tx) => tx.insert("queueEntry", [entry]));
    ctx.result.disagreements++;
  }
};

const levelOfSentences = (ctx: Ctx, usesWord: readonly Row<"sentenceUsesWord">[], demonstrates: readonly Row<"sentenceDemonstratesGrammar">[]) => {
  const wordsOf = groupBy(usesWord.filter((l) => visible(l) && ctx.live.has(l.wordId)), (l) => l.sentenceId);
  const grammarOf = groupBy(demonstrates.filter((l) => visible(l) && ctx.live.has(l.grammarPointId)), (l) => l.sentenceId);
  return (sentenceIds: readonly string[]) => {
    const words = new Map<string, JlptLevel | null>();
    const grammar: (JlptLevel | null)[] = [];
    for (const s of sentenceIds) {
      for (const w of wordsOf.get(s) || []) words.set(w.wordId, levelOf(ctx, w.wordId));
      for (const g of grammarOf.get(s) || []) grammar.push(levelOf(ctx, g.grammarPointId));
    }
    return computedLevel(words, grammar);
  };
};

type SentenceLevel = ReturnType<typeof levelOfSentences>;
type Link = { sentenceId: string } & ({ wordId: string } | { grammarPointId: string });

const levelSentences = async (ctx: Ctx, sentenceLevel: SentenceLevel, links: readonly Link[], changedSentences: readonly string[]) => {
  const linked = links.filter((l) => ctx.scope.has("wordId" in l ? l.wordId : l.grammarPointId)).map((l) => l.sentenceId);
  const touched = ctx.full ? null : new Set([...changedSentences, ...linked]);
  const sentences = touched ? (await Promise.all([...touched].map((id) => ctx.store.rows("sentence", { id })))).flat() : await ctx.store.rows("sentence");
  for (const s of sentences) {
    const { level, unlevelledWordCount } = sentenceLevel([s.id]);
    await write(ctx, s.id, "sentence", level, unlevelledWordCount);
    if (s.unlevelledWordCount !== unlevelledWordCount) ctx.writes.push((tx) => tx.update("sentence", { id: s.id }, { unlevelledWordCount }));
  }
  return touched;
};

const levelPassages = async (
  ctx: Ctx,
  sentenceLevel: SentenceLevel,
  touched: Set<string> | null,
  members: Map<string, { sentenceId: string }[]>,
  ids: readonly string[],
) => {
  for (const id of ids) {
    const sentenceIds = (members.get(id) || []).map((l) => l.sentenceId);
    if (touched && !sentenceIds.some((s) => touched.has(s))) continue;
    const { level, unlevelledWordCount } = sentenceLevel(sentenceIds);
    await write(ctx, id, "reading_passage", level, unlevelledWordCount);
  }
};

const levelStudyItems = async (ctx: Ctx, queue: readonly Row<"queueEntry">[]) => {
  const queued = new Set(queue.map((q) => JSON.stringify([q.recordId, q.detail])));
  for (const id of ctx.scope) await levelStudyItem(ctx, id, queued);
};
