// PROTOTYPE. The app only links a story's words and grammar on the next import run, so a fresh story has no highlights.
// This runs the import's own matchers on each new story's sentences, on the scratch database only.
import { randomUUID } from "node:crypto";
import { createDb } from "../../../platform/db/src/index.ts";
import { createAuthoring, matchRule } from "../../../core/content-graph/src/authoring/index.ts";
import { sentenceUsesWord } from "../../../slices/import/sources/derived-links/derive.ts";

if (!process.env.DATABASE_URL.endsWith("/ibbun_video")) throw new Error("only runs on the scratch database ibbun_video");
const db = createDb(process.env.DATABASE_URL);
const a = createAuthoring(db);
const [wordRows, forms, readings] = await Promise.all([a.rows("word"), a.rows("wordForm", { retired: false }), a.rows("wordReading", { retired: false })]);
const words = {
  words: new Set(wordRows.filter((w) => !w.retired && w.approval === "approved").map((w) => w.id)),
  retiredWords: new Set(),
  usuallyKana: new Set(wordRows.filter((w) => w.usuallyKana).map((w) => w.id)),
  forms, readings, coveredSentences: new Set(),
};
const { rows: rules } = await db.$client.query(`select g.study_item_id id, g.matcher_rule rule from content_graph.grammar_point g join content_graph.study_item si on si.id = g.study_item_id and si.approval = 'approved'
  join content_graph.computed_level cl on cl.record_id = g.study_item_id and cl.level = 'N4' where g.matcher_rule is not null`);
const { rows: [{ id: provenance }] } = await db.$client.query("select provenance_id id from content_graph.sentence_uses_word limit 1");
console.log("linker ready");
const seen = new Set((await db.$client.query("select distinct sentence_id id from content_graph.sentence_uses_word")).rows.map((r) => r.id));
for (;;) {
  const { rows } = await db.$client.query(`select distinct s.id from content_graph.sentence s join content_graph.passage_contains_sentence l on l.sentence_id = s.id and not l.retired
    join progress.texts t on t.passage_id = l.passage_id where jsonb_array_length(s.tokens) > 0 and not s.retired and not (s.id = any($1))`, [[...seen]]);
  const sentences = (await Promise.all(rows.map(({ id }) => a.rows("sentence", { id })))).flat();
  const links = sentences.length ? sentenceUsesWord({ ...words, sentences }) : [];
  for (const sentence of sentences) {
    const { id } = sentence;
    seen.add(id);
    const uses = links.filter((u) => u.sentenceId === id);
    for (const { id: grammarPointId, rule } of rules)
      for (const { start, end } of matchRule(rule, sentence.tokens))
        await a.insert("sentenceDemonstratesGrammar", [{ id: randomUUID(), sentenceId: id, grammarPointId, spanStart: start, spanEnd: end, approval: "approved", retired: false, provenanceId: provenance }]);
    if (uses.length) await a.insert("sentenceUsesWord", uses.map((u) => ({ ...u, id: randomUUID(), approval: "approved", retired: false, provenanceId: provenance })));
    console.log(sentence.text, uses.length);
  }
  await new Promise((r) => setTimeout(r, 300));
}
