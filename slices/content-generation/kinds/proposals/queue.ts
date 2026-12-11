import { z } from "zod";
import type { Authoring, GenerationRun, QueueReason } from "@ibbun/content-graph/authoring";
import { text } from "../../parse.ts";

export const CONFIDENCE = ["high", "medium", "low"] as const;

export const MergeProposalDetail = z.strictObject({
  hanabiraId: text(100),
  tanosId: text(100).nullable(),
  confidence: z.enum(CONFIDENCE),
  reason: text(1000),
});

export const enqueueProposal = (auth: Authoring, run: GenerationRun, reason: QueueReason, recordId: string, detail: z.output<typeof MergeProposalDetail>) =>
  auth.enqueue({ reason, recordId, generationRunId: run.id, generationRequestId: run.requestId, detail });
