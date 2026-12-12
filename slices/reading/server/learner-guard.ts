import type { MiddlewareHandler } from "hono";
import type { AuthEnv } from "@ibbun/auth";
import { LearnerId } from "@ibbun/shared";

export type ReadingEnv = { Variables: AuthEnv["Variables"] & { learnerId: LearnerId } };

export const holdLearnerId: MiddlewareHandler<ReadingEnv> = async (c, next) => {
  const parsed = LearnerId.safeParse(c.get("learner").learnerId);
  if (!parsed.success) return c.json({ message: "log in first" }, 401);
  c.set("learnerId", parsed.data);
  await next();
};
