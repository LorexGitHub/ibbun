import { Hono } from "hono";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import { progressIn } from "@ibbun/progress/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { createCramApi } from "../server/api.ts";

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => ({
  api: new Hono().route("/", createCramApi({ contentGraph: contentGraphIn(memory), progress: progressIn(memory), sessions, now: () => new Date() })),
});
