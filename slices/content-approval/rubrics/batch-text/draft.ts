import type { Authoring, LengthRange, TextItem } from "@ibbun/content-graph/authoring";
import type { BatchText, Texts } from "@ibbun/progress";
import { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { z } from "zod";
import { TextPlan, contextOf, passageUnit, requestOfRun, textItems, unruledPoints, type PassageUnit } from "../../src/passages.ts";

const BatchContext = z.strictObject({
  learnerId: LearnerId,
  level: z.union([JlptLevel, z.literal("unlevelled")]),
  itemIds: z.array(StudyItemId).min(1).max(500),
  plan: TextPlan,
  fixed: z.literal(true).optional(),
});

export type BatchTextDraft = PassageUnit & {
  kind: "batch-text";
  requestId: string;
  learnerId: LearnerId;
  level: JlptLevel | null;
  batch: TextItem[];
  earlier: TextItem[];
  unruled: { id: string; title: string }[];
  length: LengthRange;
  record: BatchText;
  fixed: boolean;
};

export const batchTextDrafts = async (a: Authoring, texts: Texts, runId: string): Promise<BatchTextDraft[]> => {
  const request = await requestOfRun(a, runId);
  const context = contextOf("batch-text ", BatchContext, request.reason);
  const unit = context && (await passageUnit(a, request.targetId));
  if (!context || !unit) return [];
  const record = (await texts.batchTexts(context.learnerId)).find((t) => t.passageId === request.targetId);
  if (!record) throw new Error(`Generation Request ${request.id} wrote no Batch Text record for ${request.targetId}`);
  const { plan, fixed = false } = context;
  const level = context.level === "unlevelled" ? null : context.level;
  const [batch, earlier, unruled] = await Promise.all([textItems(a, context.itemIds), textItems(a, plan.givenIds), unruledPoints(a, context.itemIds)]);
  return [{ kind: "batch-text", ...unit, requestId: request.id, learnerId: context.learnerId, level, batch, earlier, unruled, length: plan.length, record, fixed }];
};
