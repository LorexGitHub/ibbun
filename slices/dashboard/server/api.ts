import { Hono } from "hono";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph } from "@ibbun/content-graph";
import type { Progress, Texts } from "@ibbun/progress";
import { buildWayUp } from "./level.ts";
import { buildToday, type BatchSize } from "./today.ts";

export type DashboardDeps = {
  sessions: SessionResolver;
  progress: Progress;
  texts: Texts;
  contentGraph: ContentGraph;
  batchSize: BatchSize;
  now?: () => Date;
};

const NoQuery = z.strictObject({});

export const createDashboardApi = ({ sessions, progress, texts, contentGraph, batchSize, now = () => new Date() }: DashboardDeps) => {
  const { requireLearner } = createAuthGuards(sessions);
  const routes = new Hono<AuthEnv>()
    .get("/today", requireLearner(), async (c) => {
      const query = NoQuery.safeParse(c.req.queries());
      if (!query.success) return c.json({ message: z.prettifyError(query.error) }, 400);
      return c.json(await buildToday({ progress, texts, contentGraph, batchSize, learnerId: c.get("learner").learnerId, now: now() }));
    })
    .get("/levels", requireLearner(), async (c) => {
      const query = NoQuery.safeParse(c.req.queries());
      if (!query.success) return c.json({ message: z.prettifyError(query.error) }, 400);
      return c.json(await buildWayUp({ progress, texts, contentGraph, learnerId: c.get("learner").learnerId }));
    });
  return new Hono().route("/", routes);
};
