import type { Authoring } from "@ibbun/content-graph/authoring";
import { LlmError, type Llm } from "@ibbun/llm";
import { z } from "zod";
import { fill, rubricFor } from "../../src/rubrics.ts";
import type { BatchTextDraft } from "./draft.ts";

export const ReviewerProblems = z.strictObject({
  problems: z.array(z.strictObject({ sentence: z.string().min(1).max(300), why: z.string().min(1).max(300) })).max(20),
});
export type Problem = z.output<typeof ReviewerProblems>["problems"][number];

const ATTEMPTS = 2;

const pointLines = async (a: Authoring, { batch, earlier }: BatchTextDraft): Promise<string> =>
  (
    await Promise.all(
      [...batch, ...earlier].map(async (item) => {
        const [point] = await a.rows("grammarPoint", { studyItemId: item.id });
        return `- ${item.title || item.id}: ${point?.meaning ?? "no meaning recorded"}`;
      }),
    )
  ).join("\n");

export const askForProblems = async (d: { authoring: Authoring; llm: Llm }, draft: BatchTextDraft): Promise<Problem[] | undefined> => {
  const rubric = rubricFor("batch-text");
  const prompt = fill(rubric.template, {
    level: draft.level ?? "Unlevelled",
    points: await pointLines(d.authoring, draft),
    sentences: draft.lines.map(({ sentence }) => sentence.text).join("\n"),
  });
  const record = (model: string, usage: { inputTokens: number; outputTokens: number }, cost: number) =>
    d.authoring.recordGenerationRun({ requestId: draft.requestId, model, promptTemplateVersion: rubric.version, inputs: draft.batch.map((item) => item.id), tokens: usage.inputTokens + usage.outputTokens, cost });
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      const result = await d.llm.review({ system: `Flag problems in the text. Rubric ${rubric.version}.`, prompt, output: ReviewerProblems });
      await record(result.model, result.usage, result.costUsd);
      return result.output.problems;
    } catch (error) {
      if (!(error instanceof LlmError)) throw error;
      await record(error.model, error.usage, error.costUsd);
    }
  }
  return undefined;
};
