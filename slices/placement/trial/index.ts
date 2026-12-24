import { Hono } from "hono";
import { contentGraphIn } from "@ibbun/content-graph/memory";
import { progressIn } from "@ibbun/progress/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { createPlacementApi } from "../server/routes.ts";

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => ({
  api: new Hono().route("/", createPlacementApi({ graph: contentGraphIn(memory), progress: progressIn(memory), sessions, transact: (work) => work() })),
});
