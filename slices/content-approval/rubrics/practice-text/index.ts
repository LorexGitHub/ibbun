import { checkHalfUsed, checkTextLength, checkWithinReach, type Authoring, type CheckedSentence, type Failure, type LengthRange, type TextItem } from "@ibbun/content-graph/authoring";
import type { Nlp } from "@ibbun/nlp";
import type { PracticeText, Progress, Texts } from "@ibbun/progress";
import { z } from "zod";
import { TextPlan, contextOf, passageUnit, textItems, questionFailures, questionLines, requestOfRun, sentenceLines, tokenise, type PassageUnit } from "../../src/passages.ts";

/** The Practice Text a request is for, as content-generation keeps it on the request's reason. */
const PracticeContext = z.strictObject({ learnerId: z.string(), practiceTextId: z.string(), plan: TextPlan.optional() });

/** A drafted Practice Text: its Reading Passage (prose or dialogue) and Sentences, with the Learner's choices. */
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
  const record = context && (await texts.practiceTexts(context.learnerId as PracticeText["learnerId"])).find((t) => t.id === context.practiceTextId);
  if (!unit || !record) return [];
  const weakest = context.plan && (await textItems(a, context.plan.givenIds));
  return [{ kind: "practice-text", ...unit, record, weakest, length: context.plan?.length }];
};

/** Stores the tokens, then the checks a program can make (listening.md#content-rules): everything is within reach, and a dialogue's questions are well formed. */
export const checkPracticeText = async (a: Authoring, nlp: Nlp, progress: Progress, draft: PracticeTextDraft): Promise<PracticeTextCheck> => {
  const sentences = await tokenise(a, nlp, draft.lines);
  const known = new Set<string>(await progress.known(draft.record.learnerId));
  const questions = draft.passage.form === "dialogue" ? questionFailures(draft.passage.comprehensionQuestions) : [];
  const failures = [
    ...checkWithinReach(sentences, [], draft.record.level, known),
    ...(draft.weakest ? checkHalfUsed(sentences, draft.weakest) : []),
    ...(draft.length ? checkTextLength(sentences, draft.length) : []),
    ...questions,
  ];
  return { failures, sentences };
};

/** The values the rubric template needs. */
export const practiceTextValues = ({ record, passage, lines }: PracticeTextDraft): Record<string, string> => ({
  kind: "passage",
  level: record.level,
  textType: record.passageType,
  length: record.length,
  topic: record.topic ?? "none chosen",
  sentences: sentenceLines(lines),
  questions: passage.form === "dialogue" ? questionLines(passage.comprehensionQuestions) : "none: this is a passage",
});
