import { Hono } from "hono";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph, StudyItemSummary } from "@ibbun/content-graph";
import { patternOf } from "@ibbun/content-graph/pattern";
import type { LearningPath } from "@ibbun/learning-path";
import type { Progress } from "@ibbun/progress";
import type { LearnerId } from "@ibbun/shared";
import { ItemParams, LevelParams, NoQuery, SearchQuery, type ItemPage, type LevelList, type SearchResults, type Tile } from "../contract.ts";
import { itemPageOf, summaryOf } from "./page.ts";

export type BrowseDeps = {
  contentGraph: ContentGraph;
  learningPath: LearningPath;
  progress: Progress;
  sessions: SessionResolver;
};

export const createBrowseApi = ({ contentGraph, learningPath, progress, sessions }: BrowseDeps) => {
  const { requireLearner } = createAuthGuards(sessions);

  const withMastery = async (learnerId: LearnerId, found: StudyItemSummary[]): Promise<Tile[]> => {
    const mastery = new Map((await progress.items(learnerId)).map((p) => [p.studyItemId, { mastery: p.mastery }]));
    return found.flatMap((item) => {
      const summary = summaryOf(item);
      return summary ? [{ ...summary, pattern: patternOf(summary.label), mastery: "new" as const, ...mastery.get(item.id) }] : [];
    });
  };

  return new Hono<AuthEnv>()
    .get("/levels/:level", requireLearner(), async (c) => {
      const params = LevelParams.safeParse(c.req.param());
      if (!params.success) return c.json({ message: z.prettifyError(params.error) }, 400);
      const query = NoQuery.safeParse(c.req.queries());
      if (!query.success) return c.json({ message: z.prettifyError(query.error) }, 400);
      const { level } = params.data;
      const body: LevelList = { level, items: await withMastery(c.get("learner").learnerId, await contentGraph.levelList(level, "grammar_point")) };
      return c.json(body);
    })
    .get("/search", requireLearner(), async (c) => {
      const query = SearchQuery.safeParse(c.req.queries());
      if (!query.success) return c.json({ message: z.prettifyError(query.error) }, 400);
      const [text] = query.data.q;
      const body: SearchResults = { query: text, items: await withMastery(c.get("learner").learnerId, await contentGraph.search(text, { type: "grammar_point" })) };
      return c.json(body);
    })
    .get("/items/:id", requireLearner(), async (c) => {
      const params = ItemParams.safeParse(c.req.param());
      if (!params.success) return c.json({ message: z.prettifyError(params.error) }, 400);
      const query = NoQuery.safeParse(c.req.queries());
      if (!query.success) return c.json({ message: z.prettifyError(query.error) }, 400);
      const { id } = params.data;
      const { learnerId } = c.get("learner");

      const found = await contentGraph.studyItem(id);
      if (!found) return c.json({ message: "no such Grammar Point" }, 404);
      const [locked, mine] = await Promise.all([learningPath.isLocked(learnerId, id), progress.item(learnerId, id)]);
      const page = itemPageOf(found, { locked, introduced: mine.introduced, mastery: mine.mastery });
      if (!page) return c.json({ message: "no such Grammar Point" }, 404);
      const body: ItemPage = page;
      return c.json(body);
    });
};
