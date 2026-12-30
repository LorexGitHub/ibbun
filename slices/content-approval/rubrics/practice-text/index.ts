import { checkHalfUsed, checkTextLength, checkWithinReach, type Authoring, type CheckedSentence, type Failure, type LengthRange, type TextItem } from "@ibbun/content-graph/authoring";
import type { Nlp } from "@ibbun/nlp";
import type { PracticeText, Progress, Texts } from "@ibbun/progress";
import { LearnerId } from "@ibbun/shared";
import { z } from "zod";
import { TextPlan, contextOf, passageUnit, textItems, questionFailures, questionLines, requestOfRun, sentenceLines, tokenise, type PassageUnit } from "../../src/passages.ts";

const PracticeContext = z.strictObject({ learnerId: LearnerId, practiceTextId: z.uuid(), plan: TextPlan.optional() });

export type PracticeTextDraft = PassageUnit & {
  kind: "practice-text";
  record: PracticeText;
  weakest: TextItem[] | undefined;
  length: LengthRange | undefined;
};

export type PracticeTextCheck = { failures: Failure[]; sentences: CheckedSentence[] };

export const practiceTextDrafts = async (a: Authoring, texts: Texts, runId: string): Promise<PracticeTextDraft[]> => {
  const request = await requestOfRun(a, runId);
  const context = contextOf("practice-text ", PracticeContext, request.reason);
  const unit = context && (await passageUnit(a, request.targetId));
  const record = context && (await texts.practiceTexts(context.learnerId)).find((t) => t.id === context.practiceTextId);
  if (!unit || !record) return [];
  const weakest = context.plan && (await textItems(a, context.plan.givenIds));
  return [{ kind: "practice-text", ...unit, record, weakest, length: context.plan?.length }];
};

export const checkPracticeText = async (a: Authoring, nlp: Nlp, progress: Progress, draft: PracticeTextDraft, versions: Map<string, number>): Promise<PracticeTextCheck> => {
  const sentences = await tokenise(a, nlp, draft.lines, versions);
  const known = new Set<string>(await progress.known(draft.record.learnerId));
  const questions = draft.passage.form === "dialogue" ? questionFailures(draft.passage.comprehensionQuestions) : [];
  const failures = [
    ...checkWithinReach(sentences, draft.weakest ? draft.weakest : [], draft.record.level, known),
    ...(draft.weakest ? checkHalfUsed(sentences, draft.weakest) : []),
    ...(draft.length ? checkTextLength(sentences, draft.length) : []),
    ...questions,
  ];
  return { failures, sentences };
};

export const practiceTextValues = ({ record, passage, lines }: PracticeTextDraft): Record<string, string> => ({
  kind: "passage",
  level: record.level,
  textType: record.passageType,
  length: record.length,
  topic: record.topic || "none chosen",
  sentences: sentenceLines(lines),
  questions: passage.form === "dialogue" ? questionLines(passage.comprehensionQuestions) : "none: this is a passage",
});
