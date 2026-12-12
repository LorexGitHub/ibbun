import type { Authoring } from "@ibbun/content-graph/authoring";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import { currentLevel } from "@ibbun/content-graph/levels";
import type { Jobs } from "@ibbun/jobs";
import { z } from "zod";
import { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { parseStrict } from "../parse.ts";
import { TARGET } from "../kinds/example-sentence/index.ts";
import { linkExamples } from "./link-examples.ts";
import { heldForMerge } from "./merge-hold.ts";
import { passageIdOf } from "../kinds/reading-passage/index.ts";
import { contextOf, reasonOf, type BatchContext } from "../kinds/reading-passage/context.ts";

type Deps = { auth: Authoring; jobs: Jobs };
type Options = { level: JlptLevel; learnerId?: LearnerId; points?: number; texts?: number };
type Scope = { level: JlptLevel; points: number };
type Stage = { kind: string; reason: string; targets: (auth: Authoring, scope: Scope) => Promise<string[]> };

const BATCH_SIZE = 10;
const live = { retired: false } as const;
const notRejected = (rows: { approval: string }[]) => rows.some((r) => r.approval !== "rejected");

const levelOf = async (auth: Authoring, studyItemId: string) =>
  currentLevel((await auth.rows("levelCandidate", { studyItemId, ...live })).filter((c) => c.approval !== "rejected").map((c) => ({ ...c, approval: "approved" })));

const pointsAt = async (auth: Authoring, { level, points }: Scope, approval: "draft" | "approved") => {
  const all: { id: string; approval: string }[] = [];
  for (const state of ["draft", "approved"] as const)
    for (const { id } of await auth.rows("studyItem", { type: "grammar_point", approval: state, ...live })) if ((await levelOf(auth, id)) === level) all.push({ id, approval: state });
  return all.sort((a, b) => a.id.localeCompare(b.id)).slice(0, points).filter((p) => p.approval === approval).map((p) => p.id);
};

const without = async (ids: string[], has: (id: string) => Promise<boolean>) => {
  const kept: string[] = [];
  for (const id of ids) if (!(await has(id))) kept.push(id);
  return kept;
};

const STAGES: Stage[] = [
  {
    kind: "grammar-fields",
    reason: "seeded grammar point",
    targets: async (auth, scope) => {
      const held = await heldForMerge(auth);
      return (await pointsAt(auth, scope, "draft")).filter((id) => !held.has(id));
    },
  },
  {
    kind: "examples",
    reason: "grammar point below the example target",
    targets: async (auth, scope) =>
      without(
        await pointsAt(auth, scope, "approved"),
        async (studyItemId) => (await auth.rows("example", { studyItemId, ...live })).filter((e) => e.approval !== "rejected").length >= TARGET,
      ),
  },
  {
    kind: "explanation",
    reason: "grammar point without an explanation",
    targets: async (auth, scope) =>
      without(await pointsAt(auth, scope, "approved"), async (grammarPointId) => notRejected(await auth.rows("japaneseExplanation", { grammarPointId, ...live }))),
  },
];

const openMissing = async ({ auth, jobs }: Deps, { kind, reason, targets }: Stage, scope: Scope) => {
  const asked = new Set((await auth.rows("generationRequest", { kind })).map((r) => r.targetId));
  let opened = 0;
  for (const targetId of await targets(auth, scope)) {
    if (asked.has(targetId)) continue;
    const request = await auth.requestGeneration({ targetId, kind, reason });
    await jobs.enqueue(ContentGenerate, { requestId: request.id });
    opened++;
  }
  return opened;
};

const batchesAt = async (auth: Authoring, learnerId: LearnerId, level: JlptLevel): Promise<BatchContext[]> => {
  const words = await auth.rows("studyItem", { type: "word", approval: "approved", ...live });
  const ids: string[] = [];
  for (const { id } of words) if (currentLevel(await auth.rows("levelCandidate", { studyItemId: id })) === level) ids.push(id);
  ids.sort();
  const batches: BatchContext[] = [];
  for (let i = 0; i < ids.length; i += BATCH_SIZE) batches.push({ learnerId, level, itemIds: ids.slice(i, i + BATCH_SIZE).map((id) => parseStrict(StudyItemId, id, "study item id")) });
  return batches;
};

const requestBatchTexts = async ({ auth, jobs }: Deps, learnerId: LearnerId, level: JlptLevel, cap: number) => {
  const requests = await auth.rows("generationRequest", { kind: "batch-text" });
  const asked = new Set(requests.map((r) => r.targetId));
  let room = cap - requests.map((r) => contextOf(r.reason)).filter((c) => c?.learnerId === learnerId && c.level === level).length;
  let opened = 0;
  for (const context of await batchesAt(auth, learnerId, level)) {
    if (room <= 0) break;
    const targetId = passageIdOf(context);
    if (asked.has(targetId)) continue;
    const request = await auth.requestGeneration({ targetId, kind: "batch-text", reason: reasonOf(context) });
    await jobs.enqueue(ContentGenerate, { requestId: request.id });
    opened++;
    room--;
  }
  return opened;
};

export const requestLevel = async (deps: Deps, { level, learnerId, points = Infinity, texts = 10 }: Options): Promise<Record<string, number>> => {
  const counts: Record<string, number> = {};
  for (const stage of STAGES) {
    if (stage.kind === "examples") counts["linked-examples"] = await linkExamples(deps, await pointsAt(deps.auth, { level, points }, "approved"));
    counts[stage.kind] = await openMissing(deps, stage, { level, points });
  }
  counts["batch-text"] = learnerId ? await requestBatchTexts(deps, learnerId, level, texts) : 0;
  return counts;
};

const Count = z.string().regex(/^[1-9][0-9]{0,8}$/, "must be a positive whole number").transform(Number);

const CliValues = z.strictObject({
  level: JlptLevel,
  learner: LearnerId.optional(),
  points: Count.optional(),
  texts: Count.optional(),
});

export const optionsOf = (values: { level?: string; learner?: string; points?: string; texts?: string }): Options => {
  const { level, learner, points, texts } = parseStrict(CliValues, Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)), "options");
  return { level, learnerId: learner, points, texts };
};
