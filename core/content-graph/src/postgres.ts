import { and, eq, inArray, isNotNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { DbOrTx } from "@ibbun/db";
import type { JlptLevel, StudyItemId } from "@ibbun/shared";
import { emptyGraph, type Graph } from "./graph.ts";
import { creditsOf, recordProvenance } from "./licensing.ts";
import { guarded } from "./read-input.ts";
import { DEFAULT_SEARCH_LIMIT, reader, searchTerms, type ContentGraph } from "./read.ts";
import * as t from "./schema.ts";

export const createContentGraph = (db: DbOrTx): ContentGraph => guarded(rawContentGraph(db));

const rawContentGraph = (db: DbOrTx): ContentGraph => ({
  async studyItem(id) {
    return (await readerOver(db, await loadPage(db, id))).studyItem(id);
  },

  async readingPassage(id) {
    return (await readerOver(db, await loadPassage(db, id))).readingPassage(id);
  },

  async word(id) {
    return reader(await loadItems(db, [id]), new Map()).word(id);
  },

  async successorOf(id) {
    const [link] = await db
      .select({ id: t.wordSupersededBy.wordId })
      .from(t.wordSupersededBy)
      .innerJoin(t.studyItem, eq(t.studyItem.id, t.wordSupersededBy.wordId))
      .where(and(eq(t.wordSupersededBy.retiredWordId, id), visible(t.wordSupersededBy), visible(t.studyItem)))
      .orderBy(t.wordSupersededBy.id)
      .limit(1);
    return (link?.id as StudyItemId | undefined) || null;
  },

  async levelList(level, type) {
    return (await readerOver(db, await loadItems(db, await candidateIds(db, level, type)))).levelList(level, type);
  },

  async listeningClips(level) {
    return (await readerOver(db, await loadItems(db, await candidateIds(db, level, "listening_clip")))).listeningClips(level);
  },

  async atLevel(ids, level) {
    return (await readerOver(db, await loadItems(db, [...ids]))).atLevel(ids, level);
  },

  async search(query, { limit = DEFAULT_SEARCH_LIMIT, type } = {}) {
    const terms = searchTerms(query);
    if (!terms.length) return [];
    const likes = terms.map((term) => term.replace(/[\\%_]/g, (c) => `\\${c}`));
    const any = (match: (like: string) => SQL) => sql.join(likes.map(match), sql` OR `);
    const { rows } = await db.execute<{ study_item_id: string }>(sql`
      SELECT study_item_id,
             min(CASE WHEN lower(text) IN (${sql.join(terms.map((term) => sql`${term}`), sql`, `)}) THEN 0
                      WHEN ${any((like) => sql`lower(text) LIKE ${like} || '%'`)} THEN 1 ELSE 2 END) AS tier,
             NOT EXISTS (SELECT 1 FROM content_graph.level_candidate lc
                         WHERE lc.study_item_id = search_text.study_item_id AND lc.approval = 'approved' AND NOT lc.retired) AS unlevelled
      FROM content_graph.search_text
      WHERE ${any((like) => sql`lower(text) LIKE '%' || ${like} || '%'`)}
        ${type ? sql`AND study_item_id IN (SELECT id FROM content_graph.study_item WHERE type = ${type})` : sql``}
      GROUP BY study_item_id
      ORDER BY tier, unlevelled, study_item_id
      LIMIT ${limit}`);
    return (await readerOver(db, await loadItems(db, rows.map((r) => r.study_item_id)))).search(query, limit, type);
  },

  async credits() {
    const importRun = await db.select().from(t.importRun).where(isNotNull(t.importRun.appliedAt));
    return creditsOf({ importRun });
  },

  async pathItems() {
    return reader(await loadPath(db), new Map()).pathItems();
  },
});

const candidateIds = async (db: DbOrTx, level: JlptLevel, type: t.StudyItemType) =>
  (
    await db
      .selectDistinct({ id: t.studyItem.id })
      .from(t.studyItem)
      .innerJoin(t.levelCandidate, eq(t.levelCandidate.studyItemId, t.studyItem.id))
      .where(and(eq(t.studyItem.type, type), eq(t.levelCandidate.level, level), visible(t.studyItem), visible(t.levelCandidate)))
  ).map((r) => r.id);

const PATH_SENTENCES = sql`(SELECT sentence_id FROM content_graph.example UNION SELECT sentence_id FROM content_graph.clip_voices_sentence)`;
const HEARD_SENTENCES = sql`(SELECT sentence_id FROM content_graph.clip_voices_sentence)`;
const PATH_WORDS = sql`(SELECT study_item_id FROM content_graph.level_candidate UNION SELECT word_id FROM content_graph.sentence_uses_word WHERE sentence_id IN ${HEARD_SENTENCES})`;

const loadPath = async (db: DbOrTx): Promise<Graph> => {
  const [studyItem, levelCandidate, wordForm, example, sentence, wordContainsKanji, sentenceUsesWord, sentenceDemonstratesGrammar, clipVoicesSentence, kanji, word, override, japaneseExplanation] =
    await Promise.all([
      db.select().from(t.studyItem).where(and(visible(t.studyItem), or(ne(t.studyItem.type, "word"), sql`${t.studyItem.id} IN ${PATH_WORDS}`))),
      db.select().from(t.levelCandidate).where(visible(t.levelCandidate)),
      db.select().from(t.wordForm).where(and(visible(t.wordForm), sql`${t.wordForm.wordId} IN ${PATH_WORDS}`)),
      db.select().from(t.example).where(visible(t.example)),
      db.select().from(t.sentence).where(and(visible(t.sentence), sql`${t.sentence.id} IN ${PATH_SENTENCES}`)),
      db.select().from(t.wordContainsKanji).where(and(visible(t.wordContainsKanji), sql`${t.wordContainsKanji.wordId} IN ${PATH_WORDS}`)),
      db.select().from(t.sentenceUsesWord).where(and(visible(t.sentenceUsesWord), sql`${t.sentenceUsesWord.sentenceId} IN ${HEARD_SENTENCES}`)),
      db.select().from(t.sentenceDemonstratesGrammar).where(and(visible(t.sentenceDemonstratesGrammar), sql`${t.sentenceDemonstratesGrammar.sentenceId} IN ${PATH_SENTENCES}`)),
      db.select().from(t.clipVoicesSentence).where(visible(t.clipVoicesSentence)),
      db.select().from(t.kanji),
      db.select().from(t.word).where(sql`${t.word.studyItemId} IN ${PATH_WORDS}`),
      db.select().from(t.override),
      db.select().from(t.japaneseExplanation).where(and(visible(t.japaneseExplanation), isNotNull(t.japaneseExplanation.grammarPointId))),
    ]);
  return { ...emptyGraph(), studyItem, levelCandidate, wordForm, example, sentence, wordContainsKanji, sentenceUsesWord, sentenceDemonstratesGrammar, clipVoicesSentence, kanji, word, override, japaneseExplanation };
};

const visible = (table: { approval: PgColumn; retired: PgColumn }) =>
  and(eq(table.approval, "approved"), eq(table.retired, false));

const CHUNK = 1_000;
export const inChunks = async <T>(ids: string[], read: (chunk: string[]) => Promise<T[]>): Promise<T[]> => {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) rows.push(...(await read(ids.slice(i, i + CHUNK))));
  return rows;
};

const unique = (ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => id !== null))];

const loadItems = async (db: DbOrTx, ids: string[], graph: Graph = emptyGraph()): Promise<Graph> => {
  const [studyItem, kanji, word, grammarPoint, listeningClip, wordForm, wordReading, wordSense, levelCandidate] = await Promise.all([
    inChunks(ids, (c) => db.select().from(t.studyItem).where(inArray(t.studyItem.id, c))),
    inChunks(ids, (c) => db.select().from(t.kanji).where(inArray(t.kanji.studyItemId, c))),
    inChunks(ids, (c) => db.select().from(t.word).where(inArray(t.word.studyItemId, c))),
    inChunks(ids, (c) => db.select().from(t.grammarPoint).where(inArray(t.grammarPoint.studyItemId, c))),
    inChunks(ids, (c) => db.select().from(t.listeningClip).where(inArray(t.listeningClip.studyItemId, c))),
    inChunks(ids, (c) => db.select().from(t.wordForm).where(inArray(t.wordForm.wordId, c))),
    inChunks(ids, (c) => db.select().from(t.wordReading).where(inArray(t.wordReading.wordId, c))),
    inChunks(ids, (c) => db.select().from(t.wordSense).where(inArray(t.wordSense.wordId, c))),
    inChunks(ids, (c) => db.select().from(t.levelCandidate).where(inArray(t.levelCandidate.studyItemId, c))),
  ]);
  const [bySense, byGrammarPoint] = await Promise.all([
    inChunks(wordSense.map((s) => s.id), (c) => db.select().from(t.japaneseExplanation).where(inArray(t.japaneseExplanation.wordSenseId, c))),
    inChunks(ids, (c) => db.select().from(t.japaneseExplanation).where(inArray(t.japaneseExplanation.grammarPointId, c))),
  ]);
  const japaneseExplanation = [...new Map([...bySense, ...byGrammarPoint].map((e) => [e.id, e])).values()];
  const loaded = { ...graph, studyItem, kanji, word, grammarPoint, listeningClip, wordForm, wordReading, wordSense, levelCandidate, japaneseExplanation };
  return withOverrides(db, loaded);
};

const loadPage = async (db: DbOrTx, id: string): Promise<Graph> => {
  const [example, wordContainsKanji, grammarRelatesTo, clipVoicesSentence] = await Promise.all([
    db.select().from(t.example).where(eq(t.example.studyItemId, id)),
    db.select().from(t.wordContainsKanji).where(or(eq(t.wordContainsKanji.wordId, id), eq(t.wordContainsKanji.kanjiId, id))),
    db.select().from(t.grammarRelatesTo).where(eq(t.grammarRelatesTo.fromId, id)),
    db.select().from(t.clipVoicesSentence).where(eq(t.clipVoicesSentence.clipId, id)),
  ]);
  const [exampleAnswer, sentence] = await Promise.all([
    db.select().from(t.exampleAnswer).where(inArray(t.exampleAnswer.exampleId, example.map((e) => e.id))),
    db.select().from(t.sentence).where(inArray(t.sentence.id, unique([...example, ...clipVoicesSentence].map((r) => r.sentenceId)))),
  ]);
  const ends = unique([id, ...wordContainsKanji.flatMap((l) => [l.wordId, l.kanjiId]), ...grammarRelatesTo.map((l) => l.toId)]);
  return loadItems(db, ends, { ...emptyGraph(), example, exampleAnswer, sentence, wordContainsKanji, grammarRelatesTo, clipVoicesSentence });
};

const loadPassage = async (db: DbOrTx, id: string): Promise<Graph> => {
  const [readingPassage, passageContainsSentence] = await Promise.all([
    db.select().from(t.readingPassage).where(eq(t.readingPassage.id, id)),
    db.select().from(t.passageContainsSentence).where(eq(t.passageContainsSentence.passageId, id)),
  ]);
  const sentenceIds = passageContainsSentence.map((l) => l.sentenceId);
  const [sentence, sentenceUsesWord, sentenceDemonstratesGrammar] = await Promise.all([
    db.select().from(t.sentence).where(inArray(t.sentence.id, sentenceIds)),
    db.select().from(t.sentenceUsesWord).where(inArray(t.sentenceUsesWord.sentenceId, sentenceIds)),
    db.select().from(t.sentenceDemonstratesGrammar).where(inArray(t.sentenceDemonstratesGrammar.sentenceId, sentenceIds)),
  ]);
  const itemIds = unique([...sentenceUsesWord.map((u) => u.wordId), ...sentenceDemonstratesGrammar.map((d) => d.grammarPointId)]);
  const studyItem = await db.select().from(t.studyItem).where(inArray(t.studyItem.id, itemIds));
  return withOverrides(db, { ...emptyGraph(), readingPassage, passageContainsSentence, sentence, sentenceUsesWord, sentenceDemonstratesGrammar, studyItem });
};

const withOverrides = async (db: DbOrTx, graph: Graph): Promise<Graph> => {
  const recordIds = unique([
    ...graph.studyItem,
    ...graph.wordForm,
    ...graph.wordReading,
    ...graph.wordSense,
    ...graph.japaneseExplanation,
    ...graph.example,
    ...graph.exampleAnswer,
    ...graph.sentence,
    ...graph.readingPassage,
  ].map((r) => r.id));
  return { ...graph, override: await inChunks(recordIds, (c) => db.select().from(t.override).where(inArray(t.override.recordId, c))) };
};

const uuids = (ids: string[]) => sql`ARRAY[${sql.join(ids.map((id) => sql`${id}`), sql`, `)}]::uuid[]`;

const readerOver = async (db: DbOrTx, graph: Graph) => {
  const links = recordProvenance(graph);
  const { rows } = await db.execute<{ id: string }>(sql`
    WITH RECURSIVE closure(id) AS (
      SELECT unnest(${uuids([...new Set(links.values())])})
      UNION
      SELECT rp.provenance_id
      FROM closure c
      JOIN content_graph.provenance p ON p.id = c.id
      CROSS JOIN unnest(p.inputs) AS i(record_id)
      JOIN content_graph.record_provenance rp ON rp.record_id = i.record_id
    )
    SELECT id FROM closure`);
  const provenance = await db.select().from(t.provenance).where(inArray(t.provenance.id, rows.map((r) => r.id)));
  const inputs = unique(provenance.flatMap((p) => p.inputs));
  const importRunIds = unique(provenance.map((p) => (p.source.kind === "import" ? p.source.importRunId : null)));
  const [inputLinks, importRun] = await Promise.all([
    db.execute<{ record_id: string; provenance_id: string }>(
      sql`SELECT record_id, provenance_id FROM content_graph.record_provenance WHERE record_id = ANY(${uuids(inputs)})`,
    ),
    db.select().from(t.importRun).where(inArray(t.importRun.id, importRunIds)),
  ]);
  for (const r of inputLinks.rows) links.set(r.record_id, r.provenance_id);
  return reader({ ...graph, provenance, importRun }, links);
};
