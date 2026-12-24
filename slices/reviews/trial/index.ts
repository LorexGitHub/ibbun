import { Hono } from "hono";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import { learnersIn } from "@ibbun/learner/memory";
import { progressIn } from "@ibbun/progress/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { createFlagsApi } from "../flags/api.ts";
import { createReviewsApi } from "../server/api.ts";

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => {
  const progress = progressIn(memory);
  return {
    api: new Hono()
      .route("/", createReviewsApi({ sessions, learners: learnersIn(memory), contentGraph: contentGraphIn(memory), progress, now: () => new Date() }))
      .route("/", createFlagsApi({ sessions, progress, answerFlags: { flag: async () => {} } })),
  };
};
