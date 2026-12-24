import { Hono } from "hono";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import { learningPathIn } from "@ibbun/learning-path/memory";
import { progressIn } from "@ibbun/progress/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { createBrowseApi } from "../server/api.ts";

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => ({
  api: new Hono().route(
    "/",
    createBrowseApi({ contentGraph: contentGraphIn(memory), learningPath: learningPathIn(memory), progress: progressIn(memory), sessions }),
  ),
});
