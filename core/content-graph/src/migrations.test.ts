import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { collectMigrations, createDb, migrate } from "@ibbun/db";
import { startTestPostgres } from "@ibbun/db/testing";

const life = (provenance: string) => sql`'approved', false, ${provenance}`;

describe("the grammar-only migration", () => {
  it("keeps Grammar Points and Words with their ids, turns Kanji into facts, and deletes Listening Clips, Kanji and Word Examples and the two links", async () => {
    const pg = await startTestPostgres();
    const db = createDb(pg.url, { max: 1 });
    try {
      const all = await collectMigrations([resolve(import.meta.dirname, "..")]);
      const grammarOnly = all.findIndex((m) => m.id.includes("grammar_only"));
      expect(grammarOnly).toBeGreaterThan(1);
      await migrate(db.$client, all.slice(0, grammarOnly));

      const p = randomUUID();
      const [point, word, retiredWord, kanji, retiredKanji, clip, sentence] = Array.from({ length: 7 }, () => randomUUID());
      const [pointExample, wordExample, kanjiExample, wordAnswer, wordLevel, kanjiList, kanjiDerived, retiredKanjiList] = Array.from({ length: 8 }, () => randomUUID());
      await db.execute(sql`SET search_path TO content_graph`);
      await db.execute(sql`INSERT INTO provenance (id, source, licence) VALUES (${p}, '{"kind":"authored"}', 'ibbun')`);
      await db.execute(sql`INSERT INTO study_item (id, type, approval, retired, provenance_id) VALUES
        (${point}, 'grammar_point', ${life(p)}), (${word}, 'word', ${life(p)}), (${retiredWord}, 'word', 'approved', true, ${p}),
        (${kanji}, 'kanji', ${life(p)}), (${retiredKanji}, 'kanji', 'approved', true, ${p}), (${clip}, 'listening_clip', ${life(p)})`);
      await db.execute(sql`INSERT INTO grammar_point (study_item_id, title, forms, formation, register, meaning) VALUES (${point}, '〜は', '[]', '[]', 'neutral', 'topic')`);
      await db.execute(sql`INSERT INTO word (study_item_id, priority_tags) VALUES (${word}, '{ichi1}'), (${retiredWord}, '{}')`);
      await db.execute(sql`INSERT INTO kanji (study_item_id, literal, meanings, on_readings, kun_readings, grade, stroke_count, components, strokes) VALUES
        (${kanji}, '食', '{eat}', '{}', '{}', 2, 9, '{}', '{}'), (${retiredKanji}, '喰', '{}', '{}', '{}', null, 12, '{}', '{}')`);
      await db.execute(sql`INSERT INTO listening_clip (study_item_id, kind) VALUES (${clip}, 'sentence')`);
      await db.execute(sql`INSERT INTO sentence (id, text, approval, retired, provenance_id) VALUES (${sentence}, '食べる。', ${life(p)})`);
      await db.execute(sql`INSERT INTO example (id, sentence_id, study_item_id, span_start, span_end, approval, retired, provenance_id) VALUES
        (${pointExample}, ${sentence}, ${point}, 0, 1, ${life(p)}), (${wordExample}, ${sentence}, ${word}, 0, 1, ${life(p)}), (${kanjiExample}, ${sentence}, ${kanji}, 0, 1, ${life(p)})`);
      await db.execute(sql`INSERT INTO example_answer (id, example_id, kind, written, approval, retired, provenance_id) VALUES (${wordAnswer}, ${wordExample}, 'accepted', '食べる', ${life(p)})`);
      await db.execute(sql`INSERT INTO level_candidate (id, study_item_id, level, kind, approval, retired, provenance_id) VALUES
        (${wordLevel}, ${word}, 'N5', 'list', ${life(p)}), (${kanjiList}, ${kanji}, 'N4', 'list', ${life(p)}),
        (${kanjiDerived}, ${kanji}, 'N1', 'derived', ${life(p)}), (${retiredKanjiList}, ${retiredKanji}, 'N2', 'list', ${life(p)})`);
      await db.execute(sql`INSERT INTO word_contains_kanji (id, word_id, kanji_id, position, approval, retired, provenance_id) VALUES (${randomUUID()}, ${word}, ${kanji}, 0, ${life(p)})`);
      await db.execute(sql`INSERT INTO clip_voices_sentence (id, clip_id, sentence_id, position, speaker, voice, approval, retired, provenance_id) VALUES (${randomUUID()}, ${clip}, ${sentence}, 0, '男', 'v', ${life(p)})`);
      await db.execute(sql`INSERT INTO sentence_uses_word (id, sentence_id, word_id, span_start, span_end, approval, retired, provenance_id) VALUES (${randomUUID()}, ${sentence}, ${word}, 0, 3, ${life(p)})`);
      await db.execute(sql`INSERT INTO word_superseded_by (id, retired_word_id, word_id, approval, retired, provenance_id) VALUES (${randomUUID()}, ${retiredWord}, ${word}, ${life(p)})`);
      await db.execute(sql`INSERT INTO override (id, record_id, field, value, state, approval, retired, provenance_id) VALUES (${randomUUID()}, ${wordExample}, 'hint', '"x"', 'active', ${life(p)})`);
      await db.execute(sql`INSERT INTO computed_level (record_id, record_table, level) VALUES (${word}, 'study_item', 'N5'), (${kanji}, 'study_item', 'N4'), (${clip}, 'listening_clip', 'N5')`);
      await db.execute(sql`RESET search_path`);

      await migrate(db.$client, all);

      const rows = async (query: ReturnType<typeof sql>) => (await db.execute(query)).rows;
      expect(await rows(sql`SELECT id, type FROM content_graph.study_item`)).toEqual([{ id: point, type: "grammar_point" }]);
      expect(await rows(sql`SELECT id, approval, retired, provenance_id, priority_tags FROM content_graph.word ORDER BY retired`)).toEqual([
        { id: word, approval: "approved", retired: false, provenance_id: p, priority_tags: ["ichi1"] },
        { id: retiredWord, approval: "approved", retired: true, provenance_id: p, priority_tags: [] },
      ]);
      expect(await rows(sql`SELECT * FROM content_graph.kanji`)).toEqual([{ id: kanji, literal: "食", grade: 2, level: "N4" }]);
      expect(await rows(sql`SELECT id FROM content_graph.example`)).toEqual([{ id: pointExample }]);
      expect(await rows(sql`SELECT id FROM content_graph.example_answer`)).toEqual([]);
      expect(await rows(sql`SELECT id FROM content_graph.level_candidate`)).toEqual([{ id: wordLevel }]);
      expect(await rows(sql`SELECT count(*)::int AS n FROM content_graph.override`)).toEqual([{ n: 0 }]);
      expect(await rows(sql`SELECT record_id, record_table FROM content_graph.computed_level`)).toEqual([{ record_id: word, record_table: "word" }]);
      expect(await rows(sql`SELECT count(*)::int AS n FROM content_graph.sentence_uses_word`)).toEqual([{ n: 1 }]);
      expect(await rows(sql`SELECT count(*)::int AS n FROM content_graph.word_superseded_by`)).toEqual([{ n: 1 }]);
      expect(await rows(sql`SELECT to_regclass('content_graph.word_contains_kanji') AS t, to_regclass('content_graph.clip_voices_sentence') AS c, to_regclass('content_graph.listening_clip') AS l`)).toEqual([{ t: null, c: null, l: null }]);
      expect(await rows(sql`SELECT count(*)::int AS n FROM content_graph.record_provenance WHERE record_id = ${word}`)).toEqual([{ n: 1 }]);
      await expect(db.execute(sql`INSERT INTO content_graph.study_item (id, type, approval, retired, provenance_id) VALUES (${randomUUID()}, 'word', ${life(p)})`)).rejects.toThrow();
    } finally {
      await db.$client.end();
      await pg.stop();
    }
  }, 60_000);
});
