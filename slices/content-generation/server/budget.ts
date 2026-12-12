import { z } from "zod";
import type { Authoring } from "@ibbun/content-graph/authoring";
import { parseStrict } from "../parse.ts";
import type { GenerationConfig } from "./config.ts";

export type Pool = "learner" | "general";

const ExhaustedDetail = z.strictObject({ pool: z.enum(["learner", "general"]) });

const LEARNER_TRIGGERED = ["batch-text", "practice-text"];

export const poolOf = (requestKind: string): Pool => (LEARNER_TRIGGERED.includes(requestKind) ? "learner" : "general");

export const limitOf = (config: GenerationConfig, pool: Pool): number => {
  const batch = Math.floor(config.dailyTokenBudget * config.batchTextShare);
  return pool === "learner" ? batch : config.dailyTokenBudget - batch;
};

const startOfDay = (now: Date) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

export const spentToday = async (auth: Authoring, pool: Pool, now: Date): Promise<number> => {
  const poolOfRequest = new Map((await auth.rows("generationRequest")).map((r) => [r.id, poolOf(r.kind)]));
  return (await auth.rows("generationRun"))
    .filter((run) => poolOfRequest.get(run.requestId) === pool && run.at.getTime() >= startOfDay(now))
    .reduce((sum, run) => sum + run.tokens, 0);
};

export const isSpent = async (auth: Authoring, config: GenerationConfig, pool: Pool, now: Date): Promise<boolean> =>
  (await spentToday(auth, pool, now)) >= limitOf(config, pool);

export const alertExhausted = async (auth: Authoring, pool: Pool): Promise<void> => {
  const open = await auth.queue({ reason: "budget exhausted" });
  if (!open.some((entry) => parseStrict(ExhaustedDetail, entry.detail, "budget exhausted detail").pool === pool))
    await auth.enqueue({ reason: "budget exhausted", detail: { pool } });
};
