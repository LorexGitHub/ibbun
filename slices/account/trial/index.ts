import { Hono } from "hono";
import { learningPathIn } from "@ibbun/learning-path/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { createAccountApi } from "../server/api.ts";

export const createTrialPart = async ({ memory, sessions }: TrialContext): Promise<TrialPart> => ({
  api: new Hono().route("/", createAccountApi({ sessions, learningPath: learningPathIn(memory) })),
});
