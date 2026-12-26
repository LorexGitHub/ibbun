import { Hono } from "hono";
import type { z } from "zod";
import { contentGraphIn, nextPassageIn } from "@ibbun/content-graph/memory";
import type { BatchTextGenerate } from "@ibbun/content-graph/jobs";
import type { Jobs } from "@ibbun/jobs";
import { learnersIn } from "@ibbun/learner/memory";
import { learningPathIn } from "@ibbun/learning-path/memory";
import { learnBatchesIn, progressIn, textsIn } from "@ibbun/progress/memory";
import type { Memory } from "@ibbun/shared";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { createLearnApi } from "../server/learn-api.ts";

type Request = z.output<(typeof BatchTextGenerate)["payload"]>;

const cannedTexts = (memory: Memory, now: () => Date): Pick<Jobs, "enqueue"> => ({
  async enqueue(_contract, payload) {
    const { learnerId, level, itemIds } = payload as Request;
    const texts = textsIn(memory);
    const episode = (await texts.batchTexts(learnerId)).length + 1;
    await texts.record({ kind: "batch", learnerId, passageId: nextPassageIn(memory), at: now().toISOString(), level, episode, studyItemIds: itemIds, episodeSummary: "", cast: [] });
  },
});

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => {
  const now = () => new Date();
  return {
    api: new Hono().route(
      "/",
      createLearnApi({
        sessions,
        contentGraph: contentGraphIn(memory),
        progress: progressIn(memory),
        learners: learnersIn(memory),
        learningPath: learningPathIn(memory),
        jobs: cannedTexts(memory, now),
        texts: textsIn(memory),
        learnBatches: learnBatchesIn(memory),
        now,
      }),
    ),
  };
};
