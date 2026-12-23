import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { createContentGraph, type ContentGraph, type PathItem } from "./index.ts";
import { createFakeContentGraph, emptyGraph, migrateContentGraph, seedContentGraph, type Graph } from "./testing.ts";
import type { Approval } from "./schema.ts";

const pathFixture = () => {
  let n = 0;
  const next = () => `00000000-0000-7000-8000-${(++n).toString().padStart(12, "0")}`;
  const graph: Graph = emptyGraph();
  const provenanceId = next();
  graph.provenance.push({ id: provenanceId, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const life = (approval: Approval = "approved", retired = false) => ({ approval, retired, provenanceId });
  const item = (retired = false) => {
    const id = next();
    graph.studyItem.push({ id, type: "grammar_point", ...life("approved", retired) });
    graph.grammarPoint.push({ studyItemId: id, title: id, forms: [], formation: [], register: "neutral", meaning: "m", notes: null, matcherRule: null });
    graph.levelCandidate.push({ id: next(), studyItemId: id, level: "N5", kind: "list", ...life() });
    return id;
  };
  const sentence = (approval?: Approval) => {
    const id = next();
    graph.sentence.push({ id, text: "s", translationEn: null, tokens: [], unlevelledWordCount: 0, ...life(approval) });
    return id;
  };
  const example = (studyItemId: string, sentenceId: string, approval?: Approval) =>
    graph.example.push({ id: next(), sentenceId, studyItemId, spanStart: 0, spanEnd: 1, targetSenseId: null, hint: null, comprehensionQuestion: null, ...life(approval) });
  const demonstrates = (sentenceId: string, grammarPointId: string, approval?: Approval) =>
    graph.sentenceDemonstratesGrammar.push({ id: next(), sentenceId, grammarPointId, spanStart: 0, spanEnd: 1, ...life(approval) });

  const te = item();
  const masu = item();
  const gone = item(true);
  const teSentence = sentence();
  example(te, teSentence);
  demonstrates(teSentence, te);
  demonstrates(teSentence, masu);
  demonstrates(teSentence, gone);
  demonstrates(teSentence, masu, "draft");
  const explanation = (grammarPointId: string, approval?: Approval) =>
    graph.japaneseExplanation.push({ id: next(), wordSenseId: null, grammarPointId, text: "説明", ...life(approval) });
  explanation(te);
  const unexplained = item();
  example(unexplained, sentence());
  explanation(unexplained, "draft");

  const word = next();
  graph.word.push({ id: word, priorityTags: [], usuallyKana: false, ...life() });
  graph.levelCandidate.push({ id: next(), studyItemId: word, level: "N5", kind: "list", ...life() });
  graph.sentenceUsesWord.push({ id: next(), sentenceId: teSentence, wordId: word, formId: null, readingId: null, senseId: null, spanStart: 0, spanEnd: 1, ...life() });

  const expected: PathItem[] = [
    { id: te, type: "grammar_point", level: "N5", suspended: false, demonstrates: [masu] },
    { id: masu, type: "grammar_point", level: "N5", suspended: true, demonstrates: [] },
    { id: unexplained, type: "grammar_point", level: "N5", suspended: false, demonstrates: [] },
  ] as PathItem[];
  return { graph, expected };
};

const { graph, expected } = pathFixture();
const DICTIONARY = 200_000;

const contract = (make: () => Promise<ContentGraph>) => {
  it("returns the visible Grammar Points, and never a Word", async () => {
    expect(await (await make()).pathItems()).toEqual(expected);
  });
};

describe("pathItems, fake", () => {
  contract(async () => createFakeContentGraph(graph));
});

describe("pathItems, against Postgres", () => {
  let pg: TestPostgres;
  let db: Db;
  beforeAll(async () => {
    pg = await startTestPostgres();
    db = createDb(pg.url, { max: 1 });
    await migrateContentGraph(db);
    await seedContentGraph(db, graph);
  });
  afterAll(async () => {
    await db.$client.end();
    await pg.stop();
  });
  contract(async () => createContentGraph(db));

  it("stays the same beside a whole dictionary of Words with no level", async () => {
    await db.execute(sql`
      WITH entry AS (
        INSERT INTO content_graph.word (id, priority_tags, approval, retired, provenance_id)
        SELECT gen_random_uuid(), '{}', 'approved', false, ${graph.provenance[0]!.id} FROM generate_series(1, ${DICTIONARY})
        RETURNING id
      )
      INSERT INTO content_graph.word_form (id, word_id, position, text, approval, retired, provenance_id)
      SELECT gen_random_uuid(), id, 0, '語', 'approved', false, ${graph.provenance[0]!.id} FROM entry`);
    expect(await createContentGraph(db).pathItems()).toEqual(expected);
  }, 60_000);
});
