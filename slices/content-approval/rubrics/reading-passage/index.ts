import { checkBatchItemsAppear, checkHalfUsed, checkTextLength, checkWithinReach, type Authoring, type CheckedSentence, type Failure, type LengthRange, type TextItem } from "@ibbun/content-graph/authoring";
import type { Nlp } from "@ibbun/nlp";
import type { BatchText, Progress, Texts } from "@ibbun/progress";
import { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { z } from "zod";
import { TextPlan, contextOf, itemLabel, passageUnit, requestOfRun, sentenceLines, textItems, tokenise, type PassageUnit } from "../../src/passages.ts";

const BatchContext = z.strictObject({
  learnerId: LearnerId,
  level: z.union([JlptLevel, z.literal("unlevelled")]),
  itemIds: z.array(StudyItemId).min(1).max(500),
  plan: TextPlan.optional(),
});

export type BatchTextDraft = PassageUnit & {
  kind: "reading-passage";
  learnerId: string;
  level: string | null;
  items: TextItem[];
  earlier: TextItem[] | undefined;
  length: LengthRange | undefined;
  record: BatchText | undefined;
  previous: BatchText | undefined;
};

export type BatchTextCheck = { failures: Failure[]; sentences: CheckedSentence[]; items: string[] };

export const batchTextDrafts = async (a: Authoring, texts: Texts, runId: string): Promise<BatchTextDraft[]> => {
  const request = await requestOfRun(a, runId);
  const context = contextOf("batch-text ", BatchContext, request.reason);
  const unit = context && (await passageUnit(a, request.targetId));
  if (!context || !unit) return [];
  const mine = await texts.batchTexts(context.learnerId);
  const record = mine.find((t) => t.passageId === request.targetId);
  const previous = record && mine.filter((t) => t.level === record.level && t.episode === record.episode - 1).at(-1);
  const level = context.level === "unlevelled" ? null : context.level;
  const { plan } = context;
  const earlier = plan && (await textItems(a, plan.givenIds));
  return [{ kind: "reading-passage", ...unit, learnerId: context.learnerId, level, items: await textItems(a, context.itemIds), earlier, length: plan?.length, record, previous }];
};

export const checkBatchText = async (a: Authoring, nlp: Nlp, progress: Progress, draft: BatchTextDraft): Promise<BatchTextCheck> => {
  const sentences = await tokenise(a, nlp, draft.lines);
  const known = new Set<string>(await progress.known(draft.learnerId as BatchText["learnerId"]));
  const level = draft.level as Parameters<typeof checkWithinReach>[2];
  const failures = [
    ...checkBatchItemsAppear(sentences, draft.items, known),
    ...checkWithinReach(sentences, draft.items, level, known),
    ...(draft.earlier ? checkHalfUsed(sentences, draft.earlier) : []),
    ...(draft.length ? checkTextLength(sentences, draft.length) : []),
  ];
  return { failures, sentences, items: draft.items.map(itemLabel) };
};

export const batchTextValues = ({ level, record, previous, lines }: BatchTextDraft, check: BatchTextCheck): Record<string, string> => ({
  level: level || "Unlevelled",
  passageType: record?.passageType || "not recorded",
  episode: record ? String(record.episode) : "not recorded",
  episodeSummary: previous ? `Cast: ${previous.cast.join("、")}\n${previous.episodeSummary}` : "none: this is the first episode",
  items: check.items.map((name) => `- ${name}`).join("\n") || "none",
  sentences: sentenceLines(lines),
});
