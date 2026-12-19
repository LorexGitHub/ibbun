import { describe, expect, it } from "vitest";
import { Confidence, decideConfidence, type ConfidenceOutcome } from "./confidence.ts";

describe("decideConfidence", () => {
  const rows: [ConfidenceOutcome, Confidence][] = [
    [{ reviewer: "clean" }, "high"],
    [{ reviewer: "flagged", fixPassedChecks: true }, "medium"],
    [{ reviewer: "flagged", fixPassedChecks: false }, "low"],
  ];

  it.each(rows)("decides %j as %s", (outcome, confidence) => {
    expect(decideConfidence(outcome)).toBe(confidence);
  });

  it("parses only the three Confidences", () => {
    expect(Confidence.options).toEqual(["high", "medium", "low"]);
    expect(Confidence.safeParse("green").success).toBe(false);
  });
});
