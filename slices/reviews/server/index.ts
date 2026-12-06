import { Hono } from "hono";
import { createContentGraph } from "@ibbun/content-graph";
import { createAnswerFlags } from "@ibbun/content-graph/flags";
import { createLearners } from "@ibbun/learner";
import { createProgress } from "@ibbun/progress";
import type { ServerContext, ServerPart } from "@ibbun/slice";
import { createFlagsApi } from "../flags/api.ts";
import { createReviewsApi } from "./api.ts";

export const createServerPart = ({ db, sessions }: ServerContext): ServerPart => {
  const learners = createLearners(db);
  const contentGraph = createContentGraph(db);
  const progress = createProgress(db);
  const now = () => new Date();
  const reviews = createReviewsApi({ sessions, learners, contentGraph, progress, now });
  return {
    api: new Hono()
      .route("/", reviews)
      .route("/", createFlagsApi({ sessions, progress, answerFlags: createAnswerFlags(db) })),
  };
};
