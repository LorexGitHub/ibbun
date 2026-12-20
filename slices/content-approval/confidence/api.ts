import { Hono } from "hono";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { Authoring } from "@ibbun/content-graph/authoring";
import type { Texts } from "@ibbun/progress";
import { parseQuery } from "../src/http.ts";
import type { ConfidenceConfig } from "./config.ts";
import { figuresOf } from "./figures.ts";
import { Range } from "./wire.ts";

const DAYS: Record<Range, number> = { "7d": 7, "30d": 30 };
const DAY_MS = 86_400_000;

const Query = z.strictObject({ range: Range });

export const createConfidenceApi = ({
  authoring,
  texts,
  sessions,
  now,
  config,
}: {
  authoring: Authoring;
  texts: Texts;
  sessions: SessionResolver;
  now: () => Date;
  config: ConfidenceConfig;
}): Hono => {
  const api = new Hono<AuthEnv>().use(createAuthGuards(sessions).requireRole("supervisor")).get("/", async (c) => {
    const query = parseQuery(c, Query);
    if (!query.ok) return c.json({ message: query.message }, query.status);
    const since = new Date(now().getTime() - DAYS[query.data.range] * DAY_MS);
    const [batchTexts, requests] = await Promise.all([texts.batchConfidencesSince(since), authoring.generationRunsSince("batch-text", since)]);
    return c.json({ range: query.data.range, ...figuresOf({ texts: batchTexts, requests, lowShareThreshold: config.lowShareThreshold }) });
  });
  // why: the shell mounts a plain Hono; the guard's session variable is read only inside this app.
  return api as unknown as Hono;
};
