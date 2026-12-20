import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { GenerationRun, RequestRuns } from "@ibbun/content-graph/authoring";
import type { BatchConfidence } from "@ibbun/progress";
import { figuresOf, percentile } from "./figures.ts";

const AT = new Date("2026-12-20T00:00:00Z");
const text = (confidence: BatchConfidence["confidence"], passageId = randomUUID()): BatchConfidence => ({ passageId, confidence, at: AT.toISOString() });

const run = (over: Partial<GenerationRun>): GenerationRun => ({
  id: randomUUID(),
  requestId: randomUUID(),
  model: "moonshotai.kimi-k2.5",
  promptTemplateVersion: "batch-text/1",
  inputs: [],
  tokens: 0,
  inputTokens: null,
  outputTokens: null,
  cost: 0,
  at: AT,
  ...over,
});

const request = (targetId: string, runs: Partial<GenerationRun>[], status: "done" | "failed" = "done"): RequestRuns => {
  const id = randomUUID();
  return { request: { id, targetId, kind: "batch-text", reason: "r", attempts: 0, status }, runs: runs.map((r) => run({ ...r, requestId: id })) };
};

const writer = (cost: number, inputTokens: number, outputTokens: number): Partial<GenerationRun> => ({ cost, inputTokens, outputTokens, tokens: inputTokens + outputTokens });
const reviewer = (cost: number, inputTokens: number, outputTokens: number): Partial<GenerationRun> => ({
  ...writer(cost, inputTokens, outputTokens),
  model: "deepseek.v3.2",
  promptTemplateVersion: "batch-text/v1",
});

describe("percentile", () => {
  it("takes the nearest rank", () => {
    expect(percentile([5, 1, 3, 2, 4, 6, 7, 8, 9, 10], 0.9)).toBe(9);
    expect(percentile([4], 0.9)).toBe(4);
    expect(percentile([1, 2], 0.9)).toBe(2);
  });

  it("is null for nothing", () => {
    expect(percentile([], 0.9)).toBeNull();
  });
});

describe("the Confidence figures", () => {
  it("counts Batch Texts and shares High, Medium and Low among the rated ones", () => {
    const f = figuresOf({ texts: [text("high"), text("high"), text("medium"), text("low"), text(null)], requests: [], lowShareThreshold: 0.1 });
    expect(f.confidence).toEqual({ texts: 5, pending: 1, shares: { high: 0.5, medium: 0.25, low: 0.25 } });
  });

  it("has no shares when no text is rated yet", () => {
    expect(figuresOf({ texts: [text(null)], requests: [], lowShareThreshold: 0.1 }).confidence).toEqual({ texts: 1, pending: 1, shares: null });
    expect(figuresOf({ texts: [], requests: [], lowShareThreshold: 0.1 }).confidence).toEqual({ texts: 0, pending: 0, shares: null });
  });

  it("flags a Low share above the threshold, and not one at it", () => {
    const rated = (low: number, rest: number) => [...Array.from({ length: low }, () => text("low")), ...Array.from({ length: rest }, () => text("high"))];
    expect(figuresOf({ texts: rated(1, 9), requests: [], lowShareThreshold: 0.1 }).lowOverThreshold).toBe(false);
    expect(figuresOf({ texts: rated(2, 8), requests: [], lowShareThreshold: 0.1 }).lowOverThreshold).toBe(true);
    expect(figuresOf({ texts: [], requests: [], lowShareThreshold: 0.1 }).lowOverThreshold).toBe(false);
  });

  it("counts failed requests that left a batch without a text", () => {
    const written = text("high");
    const f = figuresOf({
      texts: [written],
      requests: [request(written.passageId, [writer(1, 1, 1)], "failed"), request(randomUUID(), [writer(1, 1, 1)], "failed"), request(randomUUID(), [writer(1, 1, 1)], "done")],
      lowShareThreshold: 0.1,
    });
    expect(f.withoutText).toBe(1);
  });
});

describe("the token cost per text", () => {
  it("sums every run of a text, then takes the mean and p90, split by writer and reviewer", () => {
    const [a, b] = [text("high"), text("medium")];
    const f = figuresOf({
      texts: [a, b],
      requests: [request(a.passageId, [writer(0.003, 1000, 500), writer(0.001, 200, 100), reviewer(0.0016, 400, 50)]), request(b.passageId, [writer(0.005, 1500, 700), reviewer(0.002, 600, 80)])],
      lowShareThreshold: 0.1,
    });
    expect(f.cost.texts).toBe(2);
    expect(f.cost.total.mean).toBeCloseTo(0.00605);
    expect(f.cost.total.p90).toBeCloseTo(0.007);
    expect(f.cost.writer.mean).toBeCloseTo(0.0045);
    expect(f.cost.writer.p90).toBeCloseTo(0.005);
    expect(f.cost.writer.inputTokens).toBe(1350);
    expect(f.cost.writer.outputTokens).toBe(650);
    expect(f.cost.reviewer.mean).toBeCloseTo(0.0018);
    expect(f.cost.reviewer.p90).toBeCloseTo(0.002);
    expect(f.cost.reviewer.inputTokens).toBe(500);
    expect(f.cost.reviewer.outputTokens).toBe(65);
    expect(f.cost.unsplitRuns).toBe(0);
  });

  it("counts a text with no reviewer run as zero reviewer cost", () => {
    const a = text("low");
    const f = figuresOf({ texts: [a], requests: [request(a.passageId, [writer(0.003, 100, 50)])], lowShareThreshold: 0.1 });
    expect(f.cost.reviewer).toEqual({ mean: 0, p90: 0, inputTokens: 0, outputTokens: 0 });
  });

  it("leaves runs from before the token split out of the token means and counts them", () => {
    const a = text("high");
    const f = figuresOf({
      texts: [a],
      requests: [request(a.passageId, [writer(0.003, 100, 50), { cost: 0.002, tokens: 900 }])],
      lowShareThreshold: 0.1,
    });
    expect(f.cost.writer.inputTokens).toBe(100);
    expect(f.cost.writer.outputTokens).toBe(50);
    expect(f.cost.unsplitRuns).toBe(1);
    expect(f.cost.total.mean).toBeCloseTo(0.005);
  });

  it("has no figures when no text in the range has a Generation Run", () => {
    const f = figuresOf({ texts: [text("high")], requests: [request(randomUUID(), [writer(1, 1, 1)])], lowShareThreshold: 0.1 });
    expect(f.cost).toEqual({
      texts: 0,
      unsplitRuns: 0,
      total: { mean: null, p90: null },
      writer: { mean: null, p90: null, inputTokens: null, outputTokens: null },
      reviewer: { mean: null, p90: null, inputTokens: null, outputTokens: null },
    });
  });
});
