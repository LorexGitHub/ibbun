import { Hono } from "hono";
import { createAuthGuards } from "@ibbun/auth";
import { contentGraphIn, nextPassageIn } from "@ibbun/content-graph/memory";
import { learnersIn } from "@ibbun/learner/memory";
import { clearedLevelsIn, comprehensionMarksIn, lookupsIn, progressIn, textsIn } from "@ibbun/progress/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { DEFAULT_PRACTICE } from "../practice/server/practice-api.ts";
import { createReadingApi } from "../server/reading-api.ts";

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => ({
  api: new Hono().route(
    "/",
    createReadingApi({
      contentGraph: contentGraphIn(memory),
      progress: progressIn(memory),
      texts: textsIn(memory),
      lookups: lookupsIn(memory),
      comprehensionMarks: comprehensionMarksIn(memory),
      clearedLevels: clearedLevelsIn(memory),
      learners: learnersIn(memory),
      guards: createAuthGuards(sessions),
      now: () => new Date(),
      // why: a Practice Text's passage is one the page already holds, so there is nothing to generate or wait for
      practice: { jobs: { enqueue: async () => {} }, newId: () => nextPassageIn(memory), sleep: async () => {}, config: DEFAULT_PRACTICE },
    }),
  ),
});
