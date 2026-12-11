import type { ReadingDisagreement } from "@ibbun/content-graph/authoring";
import type { Verdict } from "@ibbun/content-graph/authoring";
import { LlmError, type Llm } from "@ibbun/llm";
import { z } from "zod";
import type { ExampleCheck, ExplanationCheck } from "./checks.ts";
import type { ExampleDraft, ExplanationDraft } from "./drafts.ts";
import type { GrammarFieldsDraft } from "../rubrics/grammar-fields/index.ts";
import { practiceTextValues, type PracticeTextCheck, type PracticeTextDraft } from "../rubrics/practice-text/index.ts";
import { batchTextValues, type BatchTextCheck, type BatchTextDraft } from "../rubrics/reading-passage/index.ts";
import { grammarFieldsValues, type GrammarFieldsCheck } from "../rubrics/grammar-fields/index.ts";
import { fill, rubricFor, type Rubric } from "./rubrics.ts";

export const ReviewerAnswer = z.strictObject({
  verdicts: z.array(z.strictObject({ criterion: z.string().min(1).max(100), pass: z.boolean(), note: z.string().max(2000) })).min(1).max(50),
  confidence: z.number().min(0).max(1),
  bothReadingsAcceptable: z.boolean(),
});
export type ReviewerAnswer = z.output<typeof ReviewerAnswer>;

export type Judgement =
  | { outcome: "approved" }
  | { outcome: "rejected"; reason: string }
  | { outcome: "escalated"; reason: string };

export const judge = (criteria: readonly string[], answer: ReviewerAnswer, minConfidence: number): Judgement => {
  const failed = criteria.flatMap((criterion) => {
    const verdict = answer.verdicts.find((v) => v.criterion === criterion);
    return verdict?.pass ? [] : [`${criterion}: ${verdict?.note || "no verdict given"}`];
  });
  if (failed.length) return { outcome: "rejected", reason: failed.join("; ") };
  if (answer.bothReadingsAcceptable) return { outcome: "escalated", reason: "two readings are both acceptable" };
  if (answer.confidence < minConfidence) return { outcome: "escalated", reason: `reviewer confidence ${answer.confidence} is low` };
  return { outcome: "approved" };
};

const readings = (found: ReadingDisagreement[]): string =>
  found.length ? found.map((r) => `generator ${r.generator}, Sudachi ${r.sudachi}`).join("\n") : "none";

const answerLines = (draft: ExampleDraft): string =>
  draft.answers.map((x) => `- ${x.kind}: ${x.written}${x.reading ? ` (${x.reading})` : ""}${x.message ? ` — ${x.message}` : ""}`).join("\n") || "none";

type Reviewed = ExampleDraft | ExplanationDraft | GrammarFieldsDraft | BatchTextDraft | PracticeTextDraft;
type Checked = ExampleCheck | ExplanationCheck | GrammarFieldsCheck | BatchTextCheck | PracticeTextCheck;

const promptFor = (draft: Reviewed, check: Checked) => {
  if (draft.kind === "reading-passage") {
    const rubric = rubricFor("reading-passage");
    return { rubric, prompt: fill(rubric.template, batchTextValues(draft, check as BatchTextCheck)) };
  }
  if (draft.kind === "practice-text") {
    const rubric = rubricFor("practice-text");
    return { rubric, prompt: fill(rubric.template, practiceTextValues(draft)) };
  }
  if (draft.kind === "grammar-fields") {
    const rubric = rubricFor("grammar-fields");
    return { rubric, prompt: fill(rubric.template, grammarFieldsValues(draft, check as GrammarFieldsCheck)) };
  }
  if (draft.kind === "example") {
    const { example, sentence } = draft;
    const c = check as ExampleCheck;
    const rubric = rubricFor("example");
    const span = sentence.text.slice(example.spanStart, example.spanEnd);
    return {
      rubric,
      prompt: fill(rubric.template, {
        targetType: "Study Item",
        target: example.studyItemId,
        level: c.level,
        text: sentence.text,
        translation: sentence.translationEn!,
        span,
        hint: example.hint === null ? "none" : example.hint,
        answers: answerLines(draft),
        readingDisagreements: readings(c.readingDisagreements),
      }),
    };
  }
  const c = check as ExplanationCheck;
  const rubric = rubricFor("explanation");
  return {
    rubric,
    prompt: fill(rubric.template, {
      target: c.headwords.join("・"),
      level: c.level === null ? "Unlevelled" : c.level,
      meaning: c.meaning,
      text: draft.explanation.text,
      references: c.references.length ? c.references.map((r) => `- ${r}`).join("\n") : "none",
    }),
  };
};

// why: whole texts have no single target whose reading the Learner is asked for, so only low confidence escalates them.
const WHOLE_TEXTS = new Set<Reviewed["kind"]>(["reading-passage", "practice-text"]);

export type Asked = { answer: ReviewerAnswer; model: string } | { unusable: string; model: string };

export const askReviewer = async (llm: Llm, system: string, prompt: string): Promise<Asked> => {
  try {
    const result = await llm.review({ system, prompt, output: ReviewerAnswer });
    return { answer: result.output, model: result.model };
  } catch (error) {
    if (error instanceof LlmError) return { unusable: `the reviewer gave no usable answer: ${error.message}`, model: error.model };
    throw error;
  }
};

export type Review = { judgement: Judgement; verdicts: Verdict[]; model: string; rubric: Rubric };

export const review = async (
  llm: Llm,
  minConfidence: number,
  draft: Reviewed,
  check: Checked,
): Promise<Review> => {
  const { rubric, prompt } = promptFor(draft, check);
  const asked = await askReviewer(llm, `Judge the draft against every criterion. Rubric ${rubric.version}.`, prompt);
  if ("unusable" in asked) return { judgement: { outcome: "escalated", reason: asked.unusable }, verdicts: [], model: asked.model, rubric };
  const verdicts: Verdict[] = asked.answer.verdicts.map((v) => ({ criterion: v.criterion, pass: v.pass, note: v.note }));
  const answer = WHOLE_TEXTS.has(draft.kind) ? { ...asked.answer, bothReadingsAcceptable: false } : asked.answer;
  return { judgement: judge(rubric.criteria, answer, minConfidence), verdicts, model: asked.model, rubric };
};
