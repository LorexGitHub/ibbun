// Makes the demo Learner for the README video: an N2 Learner with two weeks of Reviews, some due today,
// and the stories already in the database. Each run makes a fresh Learner.
// Run: node --env-file-if-exists=.env assets/showcase/demo/seed-demo.mjs  (prints the email)
import { openDatabaseTarget, splitOnlineFlag } from "../../../platform/db/src/index.ts";
import { addLearner } from "../../../core/learner/src/learners.ts";
import { hashPassword } from "../../../core/learner/src/password.ts";
import { createProgress, createTexts } from "../../../core/progress/src/index.ts";

export const DEMO_PASSWORD = "ibbun-promo-demo-2026";

const { online, rest } = splitOnlineFlag(process.argv.slice(2));
if (rest.length) throw new Error(`seed-demo takes no arguments except --online, got: ${rest.join(" ")}`);
const db = openDatabaseTarget(process.env, { online, max: 2, label: "seed-demo" });
const DAY = 86_400_000;
const now = Date.now();

const pointsAt = async (level) => {
  const { rows } = await db.$client.query(
    `select si.id from content_graph.study_item si
       join content_graph.computed_level cl on cl.record_id = si.id and cl.level = $1
      where si.type = 'grammar_point' and si.approval = 'approved' and not si.retired
        and exists (select 1 from content_graph.example e where e.study_item_id = si.id and e.approval = 'approved' and not e.retired)
      order by si.id`,
    [level],
  );
  return rows.map((r) => r.id);
};

const stories = async () => {
  const { rows } = await db.$client.query(
    `select distinct on (t.passage_id) t.passage_id, t.level, t.detail, t.confidence from progress.texts t
       join content_graph.reading_passage p on p.id = t.passage_id and p.approval = 'approved' and not p.retired
      where t.kind = 'batch' order by t.passage_id, t.at`,
  );
  return rows;
};

try {
  const email = `demo-${now}@ibbun.test`;
  const { id: learnerId } = await addLearner(db, { email, role: "learner", emailVerified: true, passwordHash: await hashPassword(DEMO_PASSWORD) });
  await db.$client.query("insert into learning_path.learner_path (learner_id, seed, active_levels) values ($1, $2, $3)", [learnerId, "demo", JSON.stringify(["N2"])]);
  const progress = createProgress(db);
  const texts = createTexts(db);
  const ago = (days) => new Date(now - days * DAY).toISOString();
  const rec = (studyItemId, kind, days, extra = {}) => progress.record({ learnerId, studyItemId, kind, passed: true, at: ago(days), ...extra });

  for (const id of [...(await pointsAt("N5")), ...(await pointsAt("N4"))]) await rec(id, "manual", 15, { source: "placement" });

  const studied = (await pointsAt("N3")).slice(0, 56);
  for (const [i, id] of studied.entries()) {
    await rec(id, "learn", 14 - (i % 14) + 0.1);
  }

  for (const [i, { passage_id, level, detail, confidence }] of (await stories()).entries()) {
    const { studyItemIds, passageType } = detail;
    const text = await texts.record({ kind: "batch", learnerId, passageId: passage_id, at: ago(3 - i), level, episode: i + 1, studyItemIds, episodeSummary: "", cast: [], ...(passageType ? { passageType } : {}) });
    if (confidence) await texts.setConfidence(learnerId, text.id, confidence);
  }
  console.log(email);
} finally {
  await db.$client.end();
}
