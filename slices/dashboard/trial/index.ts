import { contentGraphIn } from "@ibbun/content-graph/memory";
import { learnersIn } from "@ibbun/learner/memory";
import { progressIn, textsIn } from "@ibbun/progress/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { createDashboardApi } from "../server/api.ts";

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => ({
  api: createDashboardApi({
    sessions,
    progress: progressIn(memory),
    texts: textsIn(memory),
    contentGraph: contentGraphIn(memory),
    pace: (learnerId) => learnersIn(memory).preferences(learnerId),
  }),
});
