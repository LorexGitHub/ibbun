import { z } from "zod";

export const Confidence = z.enum(["high", "medium", "low"]);
export type Confidence = z.infer<typeof Confidence>;

export type ConfidenceOutcome = { reviewer: "clean" } | { reviewer: "flagged"; fixPassedChecks: boolean };

export const decideConfidence = (outcome: ConfidenceOutcome): Confidence => {
  if (outcome.reviewer === "clean") return "high";
  return outcome.fixPassedChecks ? "medium" : "low";
};
