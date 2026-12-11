import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph, StudyItemSummary } from "@ibbun/content-graph";
import type { LearningPath } from "@ibbun/learning-path";
import type { Progress } from "@ibbun/progress";
import { StudyItemId, type LearnerId } from "@ibbun/shared";
import { JlptLevel, type ItemPage, type LevelList, type SearchResults, type Tile } from "../contract.ts";
import { itemPageOf, summaryOf } from "./page.ts";

export type BrowseDeps = {
  contentGraph: ContentGraph;
  learningPath: LearningPath;
  progress: Progress;
  sessions: SessionResolver;
};

/** The browse routes, mounted by the api shell at `/api/browse`. */
export const createBrowseApi = ({ contentGraph, learningPath, progress, sessions }: BrowseDeps) => {
  const { requireLearner } = createAuthGuards(sessions);

  /** Each Grammar Point with the Learner's own Mastery of it; New for one they have not met. */
  const withMastery = async (learnerId: LearnerId, found: StudyItemSummary[]): Promise<Tile[]> => {
    const mastery = new Map((await progress.items(learnerId)).map((p) => [p.studyItemId, p.mastery]));
    return found.flatMap((item) => {
      const summary = summaryOf(item);
      return summary ? [{ ...summary, mastery: mastery.get(item.id) || "new" }] : [];
    });
  };

  return new Hono<AuthEnv>()
    .get("/levels/:level", requireLearner(), async (c) => {
      const level = JlptLevel.safeParse(c.req.param("level"));
      if (!level.success) return c.json({ message: "unknown JLPT Level" }, 404);
      const body: LevelList = { level: level.data, items: await withMastery(c.get("learner").learnerId, await contentGraph.levelList(level.data, "grammar_point")) };
      return c.json(body);
    })
    .get("/search", requireLearner(), async (c) => {
      const query = c.req.query("q")?.trim() || "";
      const found = query ? await contentGraph.search(query, { type: "grammar_point" }) : [];
      const body: SearchResults = { query, items: await withMastery(c.get("learner").learnerId, found) };
      return c.json(body);
    })
    .get("/items/:id", requireLearner(), async (c) => {
      const id = StudyItemId.safeParse(c.req.param("id"));
      if (!id.success) return c.json({ message: "no such Grammar Point" }, 404);
      const { learnerId } = c.get("learner");

      const found = await contentGraph.studyItem(id.data);
      if (!found) return c.json({ message: "no such Grammar Point" }, 404);
      const [locked, mine] = await Promise.all([learningPath.isLocked(learnerId, id.data), progress.item(learnerId, id.data)]);
      const page = itemPageOf(found, { locked, introduced: mine.introduced, mastery: mine.mastery });
      if (!page) return c.json({ message: "no such Grammar Point" }, 404);
      const body: ItemPage = page;
      return c.json(body);
    });
};
