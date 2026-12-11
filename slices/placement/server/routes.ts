import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph } from "@ibbun/content-graph";
import type { Progress } from "@ibbun/progress";
import { JlptLevel, type LearnerId } from "@ibbun/shared";
import { PlacementSubmission, type PlacementItem, type PlacementList, type PlacementResult } from "../contract.ts";

/** Runs `work` in one transaction (the real one) or straight through (tests). */
export type Transact = <T>(work: (tx?: Parameters<Progress["record"]>[1]) => Promise<T>) => Promise<T>;

export type PlacementDeps = {
  graph: ContentGraph;
  progress: Progress;
  sessions: SessionResolver;
  transact: Transact;
  now?: () => Date;
};

export const createPlacementApi = ({ graph, progress, sessions, transact, now = () => new Date() }: PlacementDeps) => {
  const { requireLearner } = createAuthGuards(sessions);

  /** The Grammar Points of a level, each with its first approved Example. */
  const levelItems = async (level: JlptLevel, learnerId: LearnerId): Promise<PlacementItem[]> => {
    const [points, known] = await Promise.all([graph.levelList(level, "grammar_point"), progress.known(learnerId)]);
    const knownIds = new Set(known);
    return Promise.all(
      points.map(async (point) => {
        const first = (await graph.studyItem(point.id))?.examples[0];
        return {
          id: point.id,
          pattern: point.label,
          meaning: point.meaning ?? "",
          example: first ? { text: first.sentence.text, target: first.target } : null,
          known: knownIds.has(point.id),
        };
      }),
    );
  };

  return new Hono<AuthEnv>()
    .get("/:level", requireLearner(), async (c) => {
      const level = JlptLevel.safeParse(c.req.param("level"));
      if (!level.success) return c.json({ message: "unknown JLPT Level" }, 404);
      const body: PlacementList = { level: level.data, items: await levelItems(level.data, c.get("learner").learnerId) };
      return c.json(body);
    })
    .post("/:level", requireLearner(), async (c) => {
      const level = JlptLevel.safeParse(c.req.param("level"));
      if (!level.success) return c.json({ message: "unknown JLPT Level" }, 404);
      const submission = PlacementSubmission.safeParse(await c.req.json().catch(() => null));
      if (!submission.success) return c.json({ message: "tick at least one Grammar Point" }, 400);

      const { learnerId } = c.get("learner");
      const items = new Map((await levelItems(level.data, learnerId)).map((i) => [i.id, i]));
      const ticked = [...new Set(submission.data.studyItemIds)];
      if (ticked.some((id) => !items.has(id))) return c.json({ message: "a ticked Grammar Point is not on this level" }, 400);

      const fresh = ticked.filter((id) => !items.get(id)!.known);
      const at = now().toISOString();
      await transact(async (tx) => {
        for (const studyItemId of fresh) {
          await progress.record({ learnerId, studyItemId, kind: "manual", passed: true, at, source: "placement" }, tx);
        }
      });
      const body: PlacementResult = { recorded: fresh.length };
      return c.json(body);
    });
};
