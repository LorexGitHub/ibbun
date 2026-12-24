import { contentGraphIn } from "@ibbun/content-graph/memory";
import type { TrialContext, TrialPart } from "@ibbun/slice";
import { creditsApi } from "../server/credits-api.ts";

export const createTrialPart = async ({ memory }: TrialContext): Promise<TrialPart> => ({ api: creditsApi(() => contentGraphIn(memory)) });
