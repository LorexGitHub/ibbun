import { BatchTextGenerate, ContentGenerate, ContentReview, PracticeGenerate } from "@ibbun/content-graph/jobs";
import type { Authoring, GenerationRequest } from "@ibbun/content-graph/authoring";
import { handler, type JobHandler, type Jobs } from "@ibbun/jobs";
import { LlmError, type Llm } from "@ibbun/llm";
import type { Progress, Texts } from "@ibbun/progress";
import { z } from "zod";
import { parseStrict, text } from "../parse.ts";
import { KINDS } from "../kinds/index.ts";
import type { Kind, Plan } from "../kinds/kind.ts";
import { InvalidReason } from "../kinds/passage/reason.ts";
import { BatchContext, reasonOf } from "../kinds/reading-passage/context.ts";
import { passageIdOf } from "../kinds/reading-passage/index.ts";
import { requestPracticeText } from "../kinds/practice-text/index.ts";
import { alertExhausted, isSpent, poolOf } from "./budget.ts";
import type { GenerationConfig } from "./config.ts";

export type GenerationDeps = {
  auth: Authoring;
  llm: Llm;
  jobs: Jobs;
  progress: Progress;
  texts: Texts;
  config: GenerationConfig;
  now?: () => Date;
};

const retry = async ({ auth, jobs }: GenerationDeps, requestId: string, feedback: string) => {
  const { status } = await auth.failAttempt(requestId);
  if (status === "open") await jobs.enqueue(ContentGenerate, { requestId, feedback });
};

const call = async ({ auth, llm }: GenerationDeps, request: GenerationRequest, plan: Plan) => {
  const record = (model: string, tokens: number, cost: number) =>
    auth.recordGenerationRun({ requestId: request.id, model, promptTemplateVersion: plan.templateVersion, inputs: plan.inputs, tokens, cost });
  try {
    const result = await llm.generate({ system: plan.system, prompt: plan.prompt, output: plan.output });
    const tokens = result.usage.inputTokens + result.usage.outputTokens;
    return { ok: true as const, run: await record(result.model, tokens, result.costUsd), output: result.output };
  } catch (error) {
    if (!(error instanceof LlmError)) throw error;
    await record(error.model, error.usage.inputTokens + error.usage.outputTokens, error.costUsd);
    return { ok: false as const, error };
  }
};

const attempt = async (deps: GenerationDeps, request: GenerationRequest, plan: Plan) => {
  try {
    const result = await call(deps, request, plan);
    if (result.ok) await plan.write(result.output, result.run);
    return result;
  } catch (error) {
    await deps.auth.releaseGeneration(request.id);
    throw error;
  }
};

const planOf = async (kind: Kind | undefined, ...args: Parameters<Kind["plan"]>) => {
  try {
    return await kind?.plan(...args);
  } catch (error) {
    if (error instanceof InvalidReason) return error;
    throw error;
  }
};

const GeneratePayload = z.strictObject({ requestId: z.uuid(), feedback: text(5000).optional() });

const generate = async (deps: GenerationDeps, input: unknown) => {
  const { requestId, feedback } = parseStrict(GeneratePayload, input, "content.generate payload");
  const { auth, jobs, config, progress, texts, now = () => new Date() } = deps;
  const [request] = await auth.rows("generationRequest", { id: requestId });
  if (!request || request.status !== "open") return;

  const pool = poolOf(request.kind);
  if (await isSpent(auth, config, pool, now())) return alertExhausted(auth, pool);

  const kind = KINDS.find((k) => k.name === request.kind);
  const planned = await planOf(kind, auth, request, feedback, { progress, texts, now });
  if (planned instanceof InvalidReason) return retry(deps, requestId, planned.message);
  const plan = planned;
  if (!kind || !plan) return retry(deps, requestId, `no ${request.kind} can be generated for ${request.targetId}`);

  if (!(await auth.claimGeneration(requestId))) return;
  const result = await attempt(deps, request, plan);
  if (!result.ok) return retry(deps, requestId, result.error.message);

  await jobs.enqueue(ContentReview, { requestId, runId: result.run.id });
};

const requestBatchText = async ({ auth, jobs, texts }: GenerationDeps, input: unknown) => {
  const context = parseStrict(BatchContext, input, "batch text context");
  const targetId = passageIdOf(context);
  if ((await texts.batchTexts(context.learnerId)).some((t) => t.passageId === targetId)) return;
  const request = await auth.requestGeneration({ targetId, kind: "batch-text", reason: reasonOf(context) });
  await jobs.enqueue(ContentGenerate, { requestId: request.id });
};

export type ContentGeneration = {
  handlers: JobHandler[];
  generate(payload: unknown): Promise<void>;
  requestBatchText(context: unknown): Promise<void>;
  requestPracticeText(payload: unknown): Promise<void>;
  resumePaused(): Promise<number>;
};

export const contentGeneration = (deps: GenerationDeps): ContentGeneration => ({
  handlers: [
    handler(ContentGenerate, (payload) => generate(deps, payload)),
    handler(BatchTextGenerate, (context) => requestBatchText(deps, context)),
    handler(PracticeGenerate, (payload) => requestPracticeText(deps, payload)),
  ],
  generate: (payload) => generate(deps, payload),
  requestBatchText: (context) => requestBatchText(deps, context),
  requestPracticeText: (payload) => requestPracticeText(deps, payload),
  async resumePaused() {
    const { auth, jobs, config, now = () => new Date() } = deps;
    const open = await auth.rows("generationRequest", { status: "open" });
    let resumed = 0;
    for (const request of open) {
      if (await isSpent(auth, config, poolOf(request.kind), now())) continue;
      await jobs.enqueue(ContentGenerate, { requestId: request.id });
      resumed++;
    }
    return resumed;
  },
});
