import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph } from "@ibbun/content-graph";
import { BatchTextGenerate } from "@ibbun/content-graph/jobs";
import type { Jobs } from "@ibbun/jobs";
import type { Learners } from "@ibbun/learner";
import type { LearningPath } from "@ibbun/learning-path";
import type { Progress, Texts } from "@ibbun/progress";
import { isShowcase, StudyItemId, type JlptLevel, type LearnerId } from "@ibbun/shared";
import {
  BATCH_TEXT_LIMIT_24H,
  BatchTextQuery,
  BatchTextRequest,
  CompleteRequest,
  LevelChange,
  LevelQuery,
  LookupRequest,
  ReadRequest,
  SkipRequest,
  type Batch,
  type BatchTextStatus,
  type State,
} from "../contract.ts";
import { createNowIds } from "../learn-now/now.ts";
import { parseBody, parseParam, parseQuery } from "./input.ts";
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
    const [{ convertRomaji, explanations }, met] = await Promise.all([learners.preferences(learnerId), progress.items(learnerId)]);
    const items = await teacher.teach(ids, new Set(met.map((item) => item.studyItemId)), now().toISOString().slice(0, 10));
    return { preferences: { convertRomaji, explanations }, items };
  };

  const textOf = async (learnerId: LearnerId, ids: readonly string[]) =>
    (await texts.batchTexts(learnerId)).find((t) => sameItems(t.studyItemIds, ids));

  const batch = async (learnerId: LearnerId, level?: JlptLevel): Promise<Batch> => {
    const { batchSize } = await learners.preferences(learnerId);
    return batchOf(learnerId, await (level ? learningPath.nextAt(learnerId, level, batchSize) : learningPath.next(learnerId, batchSize)));
  };

  const nowIds = createNowIds({ teacher, learningPath });
  const batchNow = async (learnerId: LearnerId, id: StudyItemId): Promise<Batch | { refusal: Refusal }> => {
    const ids = await nowIds(learnerId, id);
    return "refusal" in ids ? ids : batchOf(learnerId, ids);
  };

  const { skip, complete } = createActions({ teacher, progress, now });

  return new Hono<AuthEnv>()
    .use(requireLearner())
    .get("/state", async (c) => c.json(await state(c.get("learner").learnerId)))
    .put("/levels", async (c) => {
      const { learnerId } = c.get("learner");
      const change = await parseBody(c, LevelChange);
      if ("reject" in change) return change.reject;
      await learningPath.setActiveLevels(learnerId, change.data.levels);
      return c.json(await state(learnerId));
    })
    .get("/batch", async (c) => {
      const query = parseQuery(c, LevelQuery);
      return "reject" in query ? query.reject : c.json(await batch(c.get("learner").learnerId, query.data.level));
    })
    .post("/batch-text", async (c) => {
      const request = await parseBody(c, BatchTextRequest);
      if ("reject" in request) return request.reject;
      const { learnerId } = c.get("learner");
      const { studyItemIds } = request.data;
      const limited = (await texts.countLast24h(learnerId, "batch", now())) >= BATCH_TEXT_LIMIT_24H;
      if (isShowcase(process.env.SHOWCASE) || limited || (await textOf(learnerId, studyItemIds))) return c.json({ enqueued: false });
      await jobs.enqueue(BatchTextGenerate, { learnerId, level: await batchLevel(contentGraph, studyItemIds), itemIds: studyItemIds });
      return c.json({ enqueued: true });
    })
    .get("/batch-text", async (c) => {
      const { learnerId } = c.get("learner");
      const query = parseQuery(c, BatchTextQuery);
      if ("reject" in query) return query.reject;
      const text = await textOf(learnerId, query.data.ids);
      if (!text) return c.json<BatchTextStatus>({ status: "writing" });
      const passage = await contentGraph.readingPassage(text.passageId);
      if (!passage) return c.json<BatchTextStatus>({ status: "checking" });
      const [{ furigana }, items] = await Promise.all([learners.preferences(learnerId), progress.items(learnerId)]);
      const byId = new Map(items.map((p) => [p.studyItemId, p.mastery]));
      const reader = { furigana, mastery: (id: StudyItemId) => byId.get(id) ?? "new", batch: new Set(text.studyItemIds) };
      return c.json<BatchTextStatus>({ status: "ready", textId: text.id, text: textView(passage, reader) });
    })
    .post("/batch-text/read", async (c) => {
      const request = await parseBody(c, ReadRequest);
      if ("reject" in request) return request.reject;
      const { learnerId } = c.get("learner");
      if (!(await texts.batchTexts(learnerId)).some((t) => t.id === request.data.textId)) return c.json({ message: "no such Batch Text" }, 404);
      await texts.markRead(learnerId, request.data.textId, now());
      return c.json({ read: true });
    })
    .post("/lookups", async (c) => {
      const request = await parseBody(c, LookupRequest);
      if ("reject" in request) return request.reject;
      const word = await contentGraph.word(request.data.wordId);
      if (!word) return c.json({ message: "no such Word" }, 404);
      return c.json(lookupView(word));
    })
    .get("/now/:id", async (c) => {
      const id = parseParam(c, "id", StudyItemId);
      if ("reject" in id) return id.reject;
      const found = await batchNow(c.get("learner").learnerId, id.data);
      return "refusal" in found ? c.json({ message: found.refusal.message }, found.refusal.status) : c.json(found);
    })
    .post("/skip", async (c) => {
      const request = await parseBody(c, SkipRequest);
      if ("reject" in request) return request.reject;
      const done = await skip(c.get("learner").learnerId, request.data);
      return "refusal" in done ? c.json({ message: done.refusal.message }, done.refusal.status) : c.json(done);
    })
    .post("/complete", async (c) => {
      const request = await parseBody(c, CompleteRequest);
      if ("reject" in request) return request.reject;
      const done = await complete(c.get("learner").learnerId, request.data);
      return "refusal" in done ? c.json({ message: done.refusal.message }, done.refusal.status) : c.json({ recorded: done.recorded });
    });
};
