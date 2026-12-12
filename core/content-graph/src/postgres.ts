import { and, eq, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { DbOrTx } from "@ibbun/db";
import type { JlptLevel, StudyItemId } from "@ibbun/shared";
import { emptyGraph, type Graph } from "./graph.ts";
import { creditsOf, recordProvenance } from "./licensing.ts";
import { DEFAULT_SEARCH_LIMIT, reader, searchTerms, type ContentGraph } from "./read.ts";
import * as t from "./schema.ts";

/**
 * The read interface over Postgres. Each read finds its candidate Study Items in
 * SQL, loads their rows, and hands them to the same pure `reader` the fake uses.
 */
export const createContentGraph = (db: DbOrTx): ContentGraph => ({
  async studyItem(id) {
    return (await readerOver(db, await loadPage(db, id))).studyItem(id);
  },

  async readingPassage(id) {
    return (await readerOver(db, await loadPassage(db, id))).readingPassage(id);
  },

  async word(id) {
    return reader(await loadWords(db, [id]), new Map()).word(id);
  },

  async successorOf(id) {
    const [link] = await db
      .select({ id: t.wordSupersededBy.wordId })
      .from(t.wordSupersededBy)
      .innerJoin(t.word, eq(t.word.id, t.wordSupersededBy.wordId))
      .where(and(eq(t.wordSupersededBy.retiredWordId, id), visible(t.wordSupersededBy), visible(t.word)))
      .orderBy(t.wordSupersededBy.id)
      .limit(1);
    return (link?.id as StudyItemId | undefined) || null;
  },

  async levelList(level, type) {
    return (await readerOver(db, await loadItems(db, await candidateIds(db, level, type)))).levelList(level, type);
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

/** The visible Study Items of `type` with a visible Level Candidate at `level`; the reader then settles the current level. */
const candidateIds = async (db: DbOrTx, level: JlptLevel, type: t.StudyItemType) =>
  (
    await db
      .selectDistinct({ id: t.studyItem.id })
      .from(t.studyItem)
      .innerJoin(t.levelCandidate, eq(t.levelCandidate.studyItemId, t.studyItem.id))
      .where(and(eq(t.studyItem.type, type), eq(t.levelCandidate.level, level), visible(t.studyItem), visible(t.levelCandidate)))
  ).map((r) => r.id);

const loadPath = async (db: DbOrTx): Promise<Graph> => {
  const [studyItem, levelCandidate, example, sentence, sentenceDemonstratesGrammar, override, japaneseExplanation] = await Promise.all([
    db.select().from(t.studyItem).where(visible(t.studyItem)),
    db.select().from(t.levelCandidate).where(and(visible(t.levelCandidate), sql`${t.levelCandidate.studyItemId} IN (SELECT id FROM content_graph.study_item)`)),
    db.select().from(t.example).where(visible(t.example)),
    db.select().from(t.sentence).where(and(visible(t.sentence), sql`${t.sentence.id} IN (SELECT sentence_id FROM content_graph.example)`)),
    db.select().from(t.sentenceDemonstratesGrammar).where(and(visible(t.sentenceDemonstratesGrammar), sql`${t.sentenceDemonstratesGrammar.sentenceId} IN (SELECT sentence_id FROM content_graph.example)`)),
    db.select().from(t.override),
    db.select().from(t.japaneseExplanation).where(and(visible(t.japaneseExplanation), isNotNull(t.japaneseExplanation.grammarPointId))),
  ]);
  return { ...emptyGraph(), studyItem, levelCandidate, example, sentence, sentenceDemonstratesGrammar, override, japaneseExplanation };
};

const visible = (table: { approval: PgColumn; retired: PgColumn }) =>
  and(eq(table.approval, "approved"), eq(table.retired, false));

/** drizzle's `inArray` overflows the stack past about 120,000 ids, so a long list is read a chunk at a time. */
const CHUNK = 1_000;
export const inChunks = async <T>(ids: string[], read: (chunk: string[]) => Promise<T[]>): Promise<T[]> => {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) rows.push(...(await read(ids.slice(i, i + CHUNK))));
  return rows;
};

const unique = (ids: (string | null)[]) => [...new Set(ids.filter((id): id is string => id !== null))];

const loadItems = async (db: DbOrTx, ids: string[], graph: Graph = emptyGraph()): Promise<Graph> => {
  const [studyItem, grammarPoint, levelCandidate, japaneseExplanation] = await Promise.all([
    inChunks(ids, (c) => db.select().from(t.studyItem).where(inArray(t.studyItem.id, c))),
    inChunks(ids, (c) => db.select().from(t.grammarPoint).where(inArray(t.grammarPoint.studyItemId, c))),
    inChunks(ids, (c) => db.select().from(t.levelCandidate).where(inArray(t.levelCandidate.studyItemId, c))),
    inChunks(ids, (c) => db.select().from(t.japaneseExplanation).where(inArray(t.japaneseExplanation.grammarPointId, c))),
  ]);
  return withOverrides(db, { ...graph, studyItem, grammarPoint, levelCandidate, japaneseExplanation });
};

const loadWords = async (db: DbOrTx, ids: string[]): Promise<Graph> => {
  const [word, wordForm, wordReading, wordSense, levelCandidate] = await Promise.all([
    db.select().from(t.word).where(inArray(t.word.id, ids)),
    db.select().from(t.wordForm).where(inArray(t.wordForm.wordId, ids)),
    db.select().from(t.wordReading).where(inArray(t.wordReading.wordId, ids)),
    db.select().from(t.wordSense).where(inArray(t.wordSense.wordId, ids)),
    db.select().from(t.levelCandidate).where(inArray(t.levelCandidate.studyItemId, ids)),
  ]);
  return withOverrides(db, { ...emptyGraph(), word, wordForm, wordReading, wordSense, levelCandidate });
};

/** The rows a Browse page needs: the item, its Examples with Sentences and answers, and its links with what they point at. */
const loadPage = async (db: DbOrTx, id: string): Promise<Graph> => {
  const [example, grammarRelatesTo] = await Promise.all([
    db.select().from(t.example).where(eq(t.example.studyItemId, id)),
    db.select().from(t.grammarRelatesTo).where(eq(t.grammarRelatesTo.fromId, id)),
  ]);
  const [exampleAnswer, sentence] = await Promise.all([
    db.select().from(t.exampleAnswer).where(inArray(t.exampleAnswer.exampleId, example.map((e) => e.id))),
    db.select().from(t.sentence).where(inArray(t.sentence.id, unique(example.map((r) => r.sentenceId)))),
  ]);
  return loadItems(db, unique([id, ...grammarRelatesTo.map((l) => l.toId)]), { ...emptyGraph(), example, exampleAnswer, sentence, grammarRelatesTo });
};

/** The rows a Reading Passage needs: it, its Sentence links, the Sentences, and the Words and Grammar Points they use. */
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
  const [word, studyItem] = await Promise.all([
    db.select().from(t.word).where(inArray(t.word.id, unique(sentenceUsesWord.map((u) => u.wordId)))),
    db.select().from(t.studyItem).where(inArray(t.studyItem.id, unique(sentenceDemonstratesGrammar.map((d) => d.grammarPointId)))),
  ]);
  return withOverrides(db, { ...emptyGraph(), readingPassage, passageContainsSentence, sentence, sentenceUsesWord, sentenceDemonstratesGrammar, word, studyItem });
};

const withOverrides = async (db: DbOrTx, graph: Graph): Promise<Graph> => {
  const recordIds = unique([
    ...graph.studyItem,
    ...graph.word,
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

/**
 * A reader over `graph` plus the Provenance its records owe Attribution to: their own, and their inputs', transitively,
 * with the Import Runs that name their datasets.
 */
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
