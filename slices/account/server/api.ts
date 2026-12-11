import { Hono, type Context } from "hono";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { LearningPath } from "@ibbun/learning-path";
import { ActiveLevels, MAX_BODY_BYTES } from "../contract.ts";

export type AccountDeps = { sessions: SessionResolver; learningPath: LearningPath };

const NoQuery = z.strictObject({});

const badQuery = (c: Context): boolean => !NoQuery.safeParse(c.req.query()).success;

const readJsonBody = async (c: Context): Promise<{ status: 400 | 413 | 415; message: string } | { value: unknown }> => {
  if (c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return { status: 415, message: "send application/json" };
  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return { status: 413, message: "body too large" };
  const text = await c.req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return { status: 413, message: "body too large" };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { status: 400, message: "body is not valid JSON" };
  }
};

export const createAccountApi = ({ sessions, learningPath }: AccountDeps) => {
  const { requireLearner } = createAuthGuards(sessions);
  return new Hono<AuthEnv>()
    .use(requireLearner())
    .get("/active-levels", async (c) => {
      if (badQuery(c)) return c.json({ message: "no query parameters are accepted" }, 400);
      return c.json({ levels: await learningPath.activeLevels(c.get("learner").learnerId) });
    })
    .put("/active-levels", async (c) => {
      if (badQuery(c)) return c.json({ message: "no query parameters are accepted" }, 400);
      const body = await readJsonBody(c);
      if ("status" in body) return c.json({ message: body.message }, body.status);
      const change = ActiveLevels.safeParse(body.value);
      if (!change.success) return c.json({ message: z.prettifyError(change.error) }, 400);
      return c.json({ levels: await learningPath.setActiveLevels(c.get("learner").learnerId, change.data.levels) });
    });
};
