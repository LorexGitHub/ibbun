import type { Row } from "../store.ts";
import { matchSenses, pairs, successorKey } from "./match.ts";
import { same, type RunCtx } from "./run.ts";
import type { WordRecord } from "./types.ts";

type Life = { approval: "approved"; retired: false; provenanceId: string };
type Sub = "wordForm" | "wordReading";
type SubFields = { wordForm: object; wordReading: object };

const live = async (ctx: RunCtx, wordId: string) => ({
  forms: (await ctx.tx.rows("wordForm", { wordId, retired: false })).sort((a, b) => a.position - b.position),
  readings: (await ctx.tx.rows("wordReading", { wordId, retired: false })).sort((a, b) => a.position - b.position),
  senses: (await ctx.tx.rows("wordSense", { wordId, retired: false })).sort((a, b) => a.position - b.position),
});

const asRecord = (key: string, { priorityTags, usuallyKana }: Pick<WordRecord, "priorityTags" | "usuallyKana">, rows: Awaited<ReturnType<typeof live>>): WordRecord => ({
  key,
  forms: rows.forms.map((f) => f.text),
  readings: rows.readings.map((r) => ({ text: r.text, pitchAccent: null })),
  senses: rows.senses.map((s) => ({ partsOfSpeech: s.partsOfSpeech, glosses: s.glosses })),
  priorityTags,
  usuallyKana,
});

const syncByText = async <N extends Sub>(ctx: RunCtx, name: N, wordId: string, old: Row<N>[], next: (SubFields[N] & { text: string })[], life: Life) => {
  for (const [position, entry] of next.entries()) {
    const kept = old.find((o) => o.text === entry.text);
    if (!kept) {
      await ctx.tx.insert(name, [{ id: ctx.clock.newId(), wordId, position, ...entry, ...(name === "wordReading" ? { pitchAccent: null } : {}), ...life } as Row<N>]);
      continue;
    }
    const pitched = name === "wordReading" && (kept as Row<"wordReading">).pitchAccent !== null;
    await ctx.tx.update(name, { id: kept.id } as never, { position, ...entry, provenanceId: pitched ? kept.provenanceId : life.provenanceId } as never);
    await ctx.checkOverrides(kept.id, entry);
  }
  for (const gone of old.filter((o) => !next.some((n) => n.text === o.text))) {
    await ctx.tx.update(name, { id: gone.id } as never, { retired: true } as never);
    await ctx.orphanOverrides(gone.id);
  }
};

const unmatchSense = async (ctx: RunCtx, sense: Row<"wordSense">) => {
  ctx.counts.unmatchedSenses++;
  await ctx.tx.update("wordSense", { id: sense.id }, { retired: true });
  await ctx.orphanOverrides(sense.id);
  for (const e of await ctx.tx.rows("japaneseExplanation", { wordSenseId: sense.id })) {
    await ctx.tx.update("japaneseExplanation", { id: e.id }, { approval: "draft" });
    await ctx.enqueue("unmatched sense", e.id, { senseId: sense.id });
  }
  for (const l of await pendingLinks(ctx, sense.id)) await redraftLink(ctx, l.id, sense.id);
};

const pendingLinks = async (ctx: RunCtx, senseId: string) => {
  const links = await ctx.tx.rows("sentenceUsesWord", { senseId });
  if (!links.length) return links;
  const queued = new Set((await ctx.tx.rows("queueEntry", { importRunId: ctx.importRunId, reason: "unmatched sense" })).map((e) => e.recordId));
  return links.filter((l) => !queued.has(l.id));
};

const redraftLink = async (ctx: RunCtx, id: string, senseId: string) => {
  await ctx.tx.update("sentenceUsesWord", { id }, { approval: "draft" });
  await ctx.enqueue("unmatched sense", id, { senseId });
};

const syncSenses = async (ctx: RunCtx, wordId: string, old: Row<"wordSense">[], next: WordRecord["senses"], life: Life) => {
  const matches = matchSenses(old, next, ctx.senseThreshold);
  for (const [position, sense] of next.entries()) {
    const kept = matches[position];
    if (kept == null) {
      await ctx.tx.insert("wordSense", [{ id: ctx.clock.newId(), wordId, position, ...sense, ...life }]);
      continue;
    }
    await ctx.tx.update("wordSense", { id: old[kept]!.id }, { position, ...sense, provenanceId: life.provenanceId });
    await ctx.checkOverrides(old[kept]!.id, sense);
  }
  for (const [i, sense] of old.entries()) if (!matches.includes(i)) await unmatchSense(ctx, sense);
};

const life = async (ctx: RunCtx): Promise<Life> => ({ approval: "approved", retired: false, provenanceId: await ctx.provenance("edrdg") });

const write = async (ctx: RunCtx, wordId: string, record: WordRecord, old: Awaited<ReturnType<typeof live>>, l: Life) => {
  await syncByText(ctx, "wordForm", wordId, old.forms, record.forms.map((text) => ({ text })), l);
  await syncByText(ctx, "wordReading", wordId, old.readings, record.readings.map(({ text }) => ({ text })), l);
  await syncSenses(ctx, wordId, old.senses, record.senses, l);
};

// why: a common sense has more links than one transaction may change, so they are redrafted in steps of their own first
const redraftSomeLinks = async (ctx: RunCtx, wordId: string, record: WordRecord, limit: number) => {
  const old = (await live(ctx, wordId)).senses;
  const matches = matchSenses(old, record.senses, ctx.senseThreshold);
  const pending: { id: string; senseId: string }[] = [];
  for (const [i, sense] of old.entries()) {
    if (!matches.includes(i)) for (const l of await pendingLinks(ctx, sense.id)) pending.push({ id: l.id, senseId: sense.id });
  }
  if (pending.length <= limit) return false;
  for (const { id, senseId } of pending.slice(0, limit)) await redraftLink(ctx, id, senseId);
  return true;
};

export const jmdict = {
  prepare: redraftSomeLinks,

  add: async (ctx: RunCtx, record: WordRecord) => {
    const id = ctx.clock.newId();
    const l = await life(ctx);
    await ctx.tx.insert("word", [{ id, priorityTags: record.priorityTags, usuallyKana: record.usuallyKana, ...l }]);
    await write(ctx, id, record, { forms: [], readings: [], senses: [] }, l);
    await ctx.sourceKey(record.key, id);
    return id;
  },

  change: async (ctx: RunCtx, id: string, record: WordRecord) => {
    const [word] = await ctx.tx.rows("word", { id });
    const old = await live(ctx, id);
    if (!word!.retired && same(asRecord(record.key, word!, old), record)) return false;
    const l = await life(ctx);
    await ctx.tx.update("word", { id }, { priorityTags: record.priorityTags, usuallyKana: record.usuallyKana, retired: false, provenanceId: l.provenanceId });
    await ctx.checkOverrides(id, { priorityTags: record.priorityTags });
    await write(ctx, id, record, old, l);
    return true;
  },

  retire: async (ctx: RunCtx, id: string, surviving: WordRecord[], idOf: (key: string) => string) => {
    const old = await live(ctx, id);
    const key = successorKey(pairs(old.forms.map((f) => f.text), old.readings.map((r) => r.text)), surviving);
    const successor = key === null ? null : idOf(key);
    await ctx.retireWord(id, successor);
    for (const sub of [...old.forms, ...old.readings, ...old.senses]) await ctx.orphanOverrides(sub.id, successor);
    if (successor) await supersede(ctx, id, successor);
  },
};

const supersede = async (ctx: RunCtx, retiredWordId: string, wordId: string) => {
  ctx.counts.superseded++;
  const provenanceId = await ctx.derivedProvenance("edrdg", [retiredWordId, wordId]);
  const draft = { approval: "draft" as const, retired: false, provenanceId };
  await ctx.tx.insert("wordSupersededBy", [{ id: ctx.clock.newId(), retiredWordId, wordId, ...draft, approval: "approved" }]);
  const level = await ctx.currentLevel(retiredWordId);
  if (level) await ctx.tx.insert("levelCandidate", [{ id: ctx.clock.newId(), studyItemId: wordId, level, kind: "editorial", ...draft }]);
};
