import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph } from "@ibbun/content-graph";
import { BatchTextGenerate } from "@ibbun/content-graph/jobs";
import type { Jobs } from "@ibbun/jobs";
import type { Learners } from "@ibbun/learner";
import type { LearningPath } from "@ibbun/learning-path";
import type { Progress, Texts } from "@ibbun/progress";
import { isShowcase, JlptLevel, type LearnerId, type StudyItemId } from "@ibbun/shared";
import {
  BATCH_TEXT_LIMIT_24H,
  BatchTextRequest,
  LevelChange,
  LookupRequest,
  ReadRequest,
  type Batch,
  type BatchTextStatus,
  type State,
} from "../contract.ts";
import { createNowIds } from "../learn-now/now.ts";
import { createActions, type Refusal } from "./actions.ts";
import { batchLevel, lookupView, sameItems, textView } from "./reading.ts";
import { createTeacher } from "./teach.ts";

export type LearnDeps = {
  sessions: SessionResolver;
  contentGraph: ContentGraph;
  progress: Progress;
  learners: Learners;
  learningPath: LearningPath;
  jobs: Pick<Jobs, "enqueue">;
  texts: Texts;
  now: () => Date;
};

export const createLearnApi = ({ sessions, contentGraph, progress, learners, learningPath, jobs, texts, now }: LearnDeps) => {
  const { requireLearner } = createAuthGuards(sessions);
  const teacher = createTeacher(contentGraph);

  const state = async (learnerId: LearnerId): Promise<State> => {
    const [activeLevels, { batchSize }] = await Promise.all([learningPath.activeLevels(learnerId), learners.preferences(learnerId)]);
    return { activeLevels, batchSize };
  };

  const batchOf = async (learnerId: LearnerId, ids: StudyItemId[]): Promise<Batch> => {
    const { convertRomaji, explanations } = await learners.preferences(learnerId);
    const taught = await Promise.all(ids.map((id) => teacher.teach(id)));
    return { preferences: { convertRomaji, explanations }, items: taught.flatMap((t) => (t ? [t] : [])) };
  };

  /** The Learner's Batch Text for exactly this batch, once generation has written it. */
  const textOf = async (learnerId: LearnerId, ids: readonly string[]) =>
    (await texts.batchTexts(learnerId)).find((t) => sameItems(t.studyItemIds, ids));

  /** The next batch from the active levels, or from one level when the door was opened for it. */
  const batch = async (learnerId: LearnerId, level?: JlptLevel): Promise<Batch> => {
    const { batchSize } = await learners.preferences(learnerId);
    return batchOf(learnerId, await (level ? learningPath.nextAt(learnerId, level, batchSize) : learningPath.next(learnerId, batchSize)));
  };

  const nowIds = createNowIds({ teacher, learningPath });
  const batchNow = async (learnerId: LearnerId, raw: string): Promise<Batch | { refusal: Refusal }> => {
    const ids = await nowIds(learnerId, raw);
    return "refusal" in ids ? ids : batchOf(learnerId, ids);
  };

  const { skip, complete } = createActions({ teacher, progress, now });

  return new Hono<AuthEnv>()
    .use(requireLearner())
    .get("/state", async (c) => c.json(await state(c.get("learner").learnerId)))
    .put("/levels", async (c) => {
      const { learnerId } = c.get("learner");
      const change = LevelChange.safeParse(await c.req.json().catch(() => null));
      if (!change.success) return c.json({ message: "not a valid list of levels" }, 400);
      await learningPath.setActiveLevels(learnerId, change.data.levels);
      return c.json(await state(learnerId));
    })
    .get("/batch", async (c) => c.json(await batch(c.get("learner").learnerId, JlptLevel.safeParse(c.req.query("level")).data)))
    .post("/batch-text", async (c) => {
      const request = BatchTextRequest.safeParse(await c.req.json().catch(() => null));
      if (!request.success) return c.json({ message: "not a valid batch" }, 400);
      const { learnerId } = c.get("learner");
      const { studyItemIds } = request.data;
      const limited = (await texts.countLast24h(learnerId, "batch", now())) >= BATCH_TEXT_LIMIT_24H;
      if (isShowcase(process.env.SHOWCASE) || limited || (await textOf(learnerId, studyItemIds))) return c.json({ enqueued: false });
      await jobs.enqueue(BatchTextGenerate, { learnerId, level: await batchLevel(contentGraph, studyItemIds), itemIds: studyItemIds });
      return c.json({ enqueued: true });
    })
    .get("/batch-text", async (c) => {
      const { learnerId } = c.get("learner");
      const ids = (c.req.query("ids") ?? "").split(",").filter(Boolean);
      const text = ids.length > 0 ? await textOf(learnerId, ids) : undefined;
      const passage = text && (await contentGraph.readingPassage(text.passageId));
      if (!text || !passage) return c.json<BatchTextStatus>({ status: "preparing" });
      const [{ furigana }, items] = await Promise.all([learners.preferences(learnerId), progress.items(learnerId)]);
      const byId = new Map(items.map((p) => [p.studyItemId, p.mastery]));
      const reader = { furigana, mastery: (id: StudyItemId) => byId.get(id) ?? "new", batch: new Set(text.studyItemIds) };
      return c.json<BatchTextStatus>({ status: "ready", textId: text.id, text: textView(passage, reader) });
    })
    .post("/batch-text/read", async (c) => {
      const request = ReadRequest.safeParse(await c.req.json().catch(() => null));
      if (!request.success) return c.json({ message: "not a Batch Text" }, 400);
      const { learnerId } = c.get("learner");
      if (!(await texts.batchTexts(learnerId)).some((t) => t.id === request.data.textId)) return c.json({ message: "no such Batch Text" }, 404);
      await texts.markRead(learnerId, request.data.textId, now());
      return c.json({ read: true });
    })
    .post("/lookups", async (c) => {
      const request = LookupRequest.safeParse(await c.req.json().catch(() => null));
      if (!request.success) return c.json({ message: "not a lookup" }, 400);
      const page = await contentGraph.studyItem(request.data.wordId);
      if (page?.item.type !== "word") return c.json({ message: "no such Word" }, 404);
      const { learnerId } = c.get("learner");
      return c.json(lookupView(page.item));
    })
    .get("/now/:id", async (c) => {
      const found = await batchNow(c.get("learner").learnerId, c.req.param("id"));
      return "refusal" in found ? c.json({ message: found.refusal.message }, found.refusal.status) : c.json(found);
    })
    .post("/skip", async (c) => {
      const done = await skip(c.get("learner").learnerId, await c.req.json().catch(() => null));
      return "refusal" in done ? c.json({ message: done.refusal.message }, done.refusal.status) : c.json(done);
    })
    .post("/complete", async (c) => {
      const done = await complete(c.get("learner").learnerId, await c.req.json().catch(() => null));
      return "refusal" in done ? c.json({ message: done.refusal.message }, done.refusal.status) : c.json({ recorded: done.recorded });
    });
};
