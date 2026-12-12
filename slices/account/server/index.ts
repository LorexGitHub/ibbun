import { Hono } from "hono";
import { createContentGraph } from "@ibbun/content-graph";
import { createLearningPath } from "@ibbun/learning-path";
import { createProgress } from "@ibbun/progress";
import type { ServerContext, ServerPart } from "@ibbun/slice";
import { createAccountApi } from "./api.ts";

export const createServerPart = ({ db, sessions }: ServerContext): ServerPart => {
  const contentGraph = createContentGraph(db);
  return { api: new Hono().route("/", createAccountApi({ sessions, learningPath: createLearningPath(db, { contentGraph, progress: createProgress(db) }) })) };
};
