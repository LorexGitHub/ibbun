import { Hono } from "hono";
import { createContentGraph } from "@ibbun/content-graph";
import { createProgress } from "@ibbun/progress";
import type { ServerContext, ServerPart } from "@ibbun/slice";
import { createCramApi } from "./api.ts";

// why: a plain Hono wrapper, so the shell sees a route table and not the auth variables
export const createServerPart = ({ db, sessions }: ServerContext): ServerPart => ({
  api: new Hono().route("/", createCramApi({ contentGraph: createContentGraph(db), progress: createProgress(db), sessions, now: () => new Date() })),
});
