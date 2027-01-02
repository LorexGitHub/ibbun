import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph } from "@ibbun/content-graph";
import type { Jobs } from "@ibbun/jobs";
import type { Learners } from "@ibbun/learner";
import type { LearningPath } from "@ibbun/learning-path";
import type { LearnBatches, Progress, Texts } from "@ibbun/progress";
import { StudyItemId, type JlptLevel, type LearnerId } from "@ibbun/shared";
import {
  BatchTextQuery,
  CompleteRequest,
  LevelChange,
  LevelQuery,
  LookupRequest,
  ReadRequest,
  SkipRequest,
  StartRequest,
  type Batch,
  type BatchTextStatus,
  type State,
} from "../contract.ts";
import { createNowIds } from "../learn-now/now.ts";
import { parseBody, parseParam, parseQuery } from "./input.ts";
import { createActions, type Refusal } from "./actions.ts";
import { createCadence } from "./cadence.ts";
import { lookupView, sameItems, textView } from "./reading.ts";
import { createTeacher } from "./teach.ts";

export type LearnDeps = {
  sessions: SessionResolver;
  contentGraph: ContentGraph;
  progress: Progress;
  learners: Learners;
  learningPath: LearningPath;
  jobs: Pick<Jobs, "enqueue">;
  texts: Texts;
  learnBatches: LearnBatches;
  now: () => Date;
};

export const createLearnApi = ({ sessions, contentGraph, progress, learners, learningPath, jobs, texts, learnBatches, now }: LearnDeps) => {
  const { requireLearner } = createAuthGuards(sessions);
  const teacher = createTeacher(contentGraph);
  const cadence = createCadence({ contentGraph, learners, learnBatches, texts, jobs, now });

  const paceOf = async (learnerId: LearnerId) => {
    const preferences = await learners.preferences(learnerId);
    const { newCards } = await progress.leftToday(learnerId, preferences, now());
    return { batchSize: preferences.batchSize, newLeft: newCards };
  };

  const state = async (learnerId: LearnerId): Promise<State> => {
    const [activeLevels, { batchSize, newLeft }, nextText, stories] = await Promise.all([
      learningPath.activeLevels(learnerId),
      paceOf(learnerId),
      cadence.next(learnerId),
      cadence.stories(learnerId),
    ]);
    return { activeLevels, batchSize, nextText, stories, doneForToday: newLeft === 0 };
  };

  const batchOf = async (learnerId: LearnerId, ids: StudyItemId[]): Promise<Batch> => {
    const [{ convertRomaji, explanations }, met] = await Promise.all([learners.preferences(learnerId), progress.items(learnerId)]);
    const items = await teacher.teach(ids, new Set(met.map((item) => item.studyItemId)), now().toISOString().slice(0, 10));
    return { preferences: { convertRomaji, explanations }, items };
  };

  const textOf = async (learnerId: LearnerId, ids: readonly string[]) =>
    (await texts.batchTexts(learnerId)).find((t) => sameItems(t.studyItemIds, ids));

  const nextIds = async (learnerId: LearnerId, level?: JlptLevel) => {
    const { batchSize, newLeft } = await paceOf(learnerId);
    const size = Math.min(batchSize, newLeft);
    if (size === 0) return [];
    return level ? learningPath.nextAt(learnerId, level, size) : learningPath.next(learnerId, size);
  };
  const batch = async (learnerId: LearnerId, level?: JlptLevel): Promise<Batch> => batchOf(learnerId, await nextIds(learnerId, level));

  const nowIds = createNowIds({ teacher, learningPath });
  const batchNow = async (learnerId: LearnerId, id: StudyItemId): Promise<Batch | { refusal: Refusal }> => {
    const ids = await nowIds(learnerId, id);
    return "refusal" in ids ? ids : batchOf(learnerId, ids);
  };

  const { skip, complete } = createActions({ teacher, progress, cadence, now });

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
    .post("/start", async (c) => {
      const request = await parseBody(c, StartRequest);
      if ("reject" in request) return request.reject;
      const { learnerId } = c.get("learner");
      await cadence.starting(learnerId, () => nextIds(learnerId, request.data.level));
      return c.json({ started: true });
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
      return "refusal" in done ? c.json({ message: done.refusal.message }, done.refusal.status) : c.json(done);
    });
};
