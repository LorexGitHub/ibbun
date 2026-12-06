import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { LearningPath } from "@ibbun/learning-path";
import { ActiveLevels } from "../contract.ts";

export type AccountDeps = { sessions: SessionResolver; learningPath: LearningPath };

/** The Learner's Active Levels. The rest of account (sign-up, sessions, preferences) is core `learner`'s own API. */
export const createAccountApi = ({ sessions, learningPath }: AccountDeps) => {
  const { requireLearner } = createAuthGuards(sessions);
  return new Hono<AuthEnv>()
    .use(requireLearner())
    .get("/active-levels", async (c) => c.json({ levels: await learningPath.activeLevels(c.get("learner").learnerId) }))
    .put("/active-levels", async (c) => {
      const change = ActiveLevels.safeParse(await c.req.json().catch(() => null));
      if (!change.success) return c.json({ message: "not a valid list of levels" }, 400);
      return c.json({ levels: await learningPath.setActiveLevels(c.get("learner").learnerId, change.data.levels) });
    });
};
