import type { MiddlewareHandler } from "hono";
import { holdsRole, LearnerSession, type Role, type SessionResolver } from "./session.ts";

export type AuthEnv = { Variables: { learner: LearnerSession } };

export const createAuthGuards = (sessions: SessionResolver) => {
  const requireRole =
    (role: Role): MiddlewareHandler<AuthEnv> =>
    async (c, next) => {
      const resolved = await sessions.resolve(c.req.raw.headers);
      if (resolved === null || resolved === undefined) return c.json({ message: "log in first" }, 401);
      const session = LearnerSession.safeParse(resolved);
      if (!session.success) return c.json({ message: "log in first" }, 401);
      if (!holdsRole(session.data.role, role)) return c.json({ message: "not allowed" }, 403);
      c.set("learner", session.data);
      await next();
    };
  return { requireLearner: () => requireRole("learner"), requireRole };
};
