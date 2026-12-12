/** Why something waits in the Content Approval queue (content-approval.md, import-pipeline.md#the-queue). */
export const QUEUE_REASONS = [
  "stale override",
  "orphaned override",
  "example redrafted",
  "superseded",
  "unmatched sense",
  "suspended",
  "breaker tripped",
  "budget exhausted",
  "generation failed",
  "escalated",
  "staleness alarm",
  "level disagreement",
  "merge proposal",
  "sense alignment",
  "answer flag",
] as const;
export type QueueReason = (typeof QUEUE_REASONS)[number];
