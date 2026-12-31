// PROTOTYPE, wipe me. Makes the Learner for the showcase videos in a scratch copy of the content database:
// N5 known, half of N4 studied, and one Learn batch away from a story about FRESH + EARLIER.
import { createHash } from "node:crypto";
import { createDb } from "../../../platform/db/src/index.ts";
import { addLearner, createLearners } from "../../../core/learner/src/learners.ts";
import { hashPassword } from "../../../core/learner/src/password.ts";
import { createLearnBatches, createProgress } from "../../../core/progress/src/index.ts";

if (!process.env.DATABASE_URL.endsWith("/ibbun_video")) throw new Error("only runs on the scratch database ibbun_video");
export const PASSWORD = "ibbun-promo-demo-2026";
const FRESH = ["Verb ながら", "Verb てしまう", "～かもしれない"];
const EARLIER = ["Verb たほうがいい", "Verb てみる"];
const LATER = process.argv.includes("--later");
const DAY = 86_400_000;
const now = Date.now();
const ago = (days) => new Date(now - days * DAY).toISOString();
const db = createDb(process.env.DATABASE_URL);
const pointsAt = async (level) =>
  (await db.$client.query(
    `select si.id, g.title from content_graph.study_item si join content_graph.grammar_point g on g.study_item_id = si.id
       join content_graph.computed_level cl on cl.record_id = si.id and cl.level = $1
      where si.approval = 'approved' and not si.retired
        and exists (select 1 from content_graph.example e where e.study_item_id = si.id and e.approval = 'approved' and not e.retired)
      order by si.id`, [level])).rows;

const email = `video-${now}@ibbun.test`;
const { id: learnerId } = await addLearner(db, { email, role: "learner", emailVerified: true, passwordHash: await hashPassword(PASSWORD) });
await createLearners(db).changePreferences(learnerId, { batchSize: 3, furigana: "on" });
const progress = createProgress(db);
const rec = (studyItemId, kind, days, extra = {}) => progress.record({ learnerId, studyItemId, kind, passed: true, at: ago(days), ...extra });

for (const { id } of await pointsAt("N5")) await rec(id, "manual", 1, { source: "placement" });
const n4 = await pointsAt("N4");
const idOf = (title) => n4.find((p) => p.title === title).id;
const rest = n4.filter((p) => ![...FRESH, ...EARLIER].includes(p.title));
if (LATER) for (const title of FRESH) for (const [kind, days] of [["learn", 30], ["srs", 29], ["srs", 26]]) await rec(idOf(title), kind, days);
for (const [i, { id }] of rest.slice(0, 48).entries()) await (LATER ? rec(id, "manual", 1, { source: "placement" }) : i < 12 ? rec(id, "learn", 14 - i + 0.1) : rec(id, "manual", 1, { source: "placement" }));
const batches = createLearnBatches(db);
for (const [i, title] of EARLIER.entries()) {
  await rec(idOf(title), LATER ? "manual" : "learn", 1.1 - i * 0.2, LATER ? { source: "placement" } : {});
  await batches.complete({ learnerId, studyItemIds: [idOf(title)], at: ago(1.1 - i * 0.2) });
}

const waiting = [...rest.slice(48).map((p) => p.id), ...FRESH.map(idOf)];
const wanted = new Set(FRESH.map(idOf));
const tie = (seed, id) => createHash("sha256").update(`${seed}:${id}`).digest("hex");
let seed = 0;
for (; ; seed++) {
  const fresh = [...wanted].map((id) => tie(seed, id));
  if (fresh[0] < fresh[1] && fresh[1] < fresh[2] && waiting.every((id) => wanted.has(id) || tie(seed, id) > fresh[2])) break;
}
await db.$client.query("insert into learning_path.learner_path (learner_id, seed, active_levels) values ($1, $2, $3)", [learnerId, String(seed), JSON.stringify(["N4"])]);
console.log(email);
await db.$client.end();
