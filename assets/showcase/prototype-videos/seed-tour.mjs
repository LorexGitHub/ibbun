// PROTOTYPE, wipe me. The Learner for the feature tour: N5 and N4 done, N3 half way, two weeks of history and a shelf of stories.
import { createDb } from "../../../platform/db/src/index.ts";
import { addLearner, createLearners } from "../../../core/learner/src/learners.ts";
import { hashPassword } from "../../../core/learner/src/password.ts";
import { createProgress, createTexts } from "../../../core/progress/src/index.ts";

if (!process.env.DATABASE_URL.endsWith("/ibbun_video")) throw new Error("only runs on the scratch database ibbun_video");
const db = createDb(process.env.DATABASE_URL);
const now = Date.now();
const ago = (days) => new Date(now - days * 86_400_000).toISOString();
const pointsAt = async (level) =>
  (await db.$client.query(
    `select si.id from content_graph.study_item si join content_graph.computed_level cl on cl.record_id = si.id and cl.level = $1
      where si.approval = 'approved' and not si.retired
        and exists (select 1 from content_graph.example e where e.study_item_id = si.id and e.approval = 'approved' and not e.retired) order by si.id`, [level])).rows.map((r) => r.id);
const email = `tour-${now}@ibbun.test`;
const { id: learnerId } = await addLearner(db, { email, role: "learner", emailVerified: true, passwordHash: await hashPassword("ibbun-promo-demo-2026") });
await createLearners(db).changePreferences(learnerId, { batchSize: 5, furigana: "on" });
await db.$client.query("insert into learning_path.learner_path (learner_id, seed, active_levels) values ($1, 'tour', $2)", [learnerId, JSON.stringify(["N3"])]);
const progress = createProgress(db);
const rec = (studyItemId, kind, days, extra = {}) => progress.record({ learnerId, studyItemId, kind, passed: true, at: ago(days), ...extra });
for (const level of ["N5", "N4"]) for (const id of await pointsAt(level)) await rec(id, "manual", 1, { source: "placement" });
const n3 = await pointsAt("N3");
for (const [i, id] of n3.slice(0, 54).entries()) await (i < 14 ? rec(id, "learn", 14 - i + 0.1) : rec(id, "manual", 1, { source: "placement" }));
const texts = createTexts(db);
const { rows } = await db.$client.query(`select distinct on (p.title) t.passage_id, t.level, t.detail from progress.texts t join content_graph.reading_passage p on p.id = t.passage_id and p.approval = 'approved'
  where t.kind = 'batch' and exists (select 1 from content_graph.passage_contains_sentence l join content_graph.sentence_uses_word w on w.sentence_id = l.sentence_id where l.passage_id = p.id) order by p.title, t.at desc`);
for (const [i, { passage_id, level, detail }] of rows.entries()) {
  const text = await texts.record({ kind: "batch", learnerId, passageId: passage_id, at: ago(rows.length - i), level, episode: i + 1, studyItemIds: detail.studyItemIds, episodeSummary: "", cast: [], ...(detail.passageType ? { passageType: detail.passageType } : {}) });
  await texts.setConfidence(learnerId, text.id, "high");
}
console.log(email);
await db.$client.end();
