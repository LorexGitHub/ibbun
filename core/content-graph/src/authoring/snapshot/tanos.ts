import type { JlptLevel } from "@ibbun/shared";
import type { RunCtx } from "./run.ts";
import type { KanjiLevelRecord } from "./types.ts";

const kanjiFor = async (ctx: RunCtx, literal: string) => {
  const [kanji] = await ctx.tx.rows("kanji", { literal });
  if (kanji) return kanji;
  if ((await ctx.tx.rows("sourceKey", { dataset: "kanjidic" })).length === 0) throw new Error("import KANJIDIC2 first: there are no Kanji to attach levels to");
  return null;
};

const setLevel = async (ctx: RunCtx, id: string, level: JlptLevel | null) => {
  const [kanji] = await ctx.tx.rows("kanji", { id });
  if (!kanji || kanji.level === level) return false;
  await ctx.tx.update("kanji", { id }, { level });
  ctx.counts.levelsChanged++;
  return true;
};

export const tanos = {
  add: async (ctx: RunCtx, record: KanjiLevelRecord) => {
    const kanji = await kanjiFor(ctx, record.key);
    if (!kanji) {
      ctx.notes.push(`${record.key} is not in KANJIDIC2: skipped`);
      return null;
    }
    await setLevel(ctx, kanji.id, record.level);
    await ctx.sourceKey(record.key, kanji.id);
    return kanji.id;
  },

  change: (ctx: RunCtx, id: string, record: KanjiLevelRecord) => setLevel(ctx, id, record.level),

  retire: async (ctx: RunCtx, id: string) => {
    ctx.counts.retired++;
    await setLevel(ctx, id, null);
  },
};
