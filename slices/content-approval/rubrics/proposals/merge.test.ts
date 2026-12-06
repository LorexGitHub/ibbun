import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph, type Graph } from "@ibbun/content-graph/testing";
import type { JlptLevel } from "@ibbun/shared";
import { createFakeLlm, loadLlmConfig, type FakeLlmCall } from "@ibbun/llm";
import { DEFAULT_CONFIG } from "../../src/config.ts";
import { rubricFor } from "../../src/rubrics.ts";
import { reviewMergeProposals } from "./index.ts";

const criteria = rubricFor("proposals").criteria;

const answering = ({ fail = [] as string[], confidence = 0.95 } = {}) => (call: FakeLlmCall) => {
  void call;
  return { verdicts: criteria.map((criterion) => ({ criterion, pass: !fail.includes(criterion), note: fail.includes(criterion) ? `${criterion} is off` : "fine" })), confidence, bothReadingsAcceptable: false };
};

const world = () => {
  const graph: Graph = emptyGraph();
  const a = createFakeAuthoring(graph);
  const life = (provenanceId: string) => ({ approval: "approved" as const, retired: false, provenanceId });
  const hanabiraProvenance = randomUUID();
  const tanosProvenance = randomUUID();
  graph.provenance.push(
    { id: hanabiraProvenance, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] },
    { id: tanosProvenance, source: { kind: "authored", by: "test" }, licence: "cc-by", author: "Jonathan Waller", sourceUrl: "http://www.tanos.co.uk/jlpt/", inputs: [] },
  );

  const point = (title: string, provenanceId: string, level?: JlptLevel) => {
    const id = randomUUID();
    graph.studyItem.push({ id, type: "grammar_point", ...life(provenanceId) });
    graph.grammarPoint.push({ studyItemId: id, title, forms: [{ text: title, register: "polite" }], formation: [], register: "neutral", meaning: `meaning of ${title}`, notes: null, matcherRule: null });
    if (level) graph.levelCandidate.push({ id: randomUUID(), studyItemId: id, level, kind: "list", ...life(provenanceId) });
    return id;
  };

  const hanabira = point("〜てしまう", hanabiraProvenance, "N4");
  const tanos = point("〜てしまう (Tanos)", tanosProvenance, "N3");
  const alone = point("〜ばかり", tanosProvenance, "N3");

  const propose = (tanosId: string | null, hanabiraId = hanabira) =>
    a.enqueue({ reason: "merge proposal", recordId: hanabiraId, detail: { hanabiraId, tanosId, confidence: "high", reason: "same pattern" } });
  const run = (answer = answering()) => reviewMergeProposals({ authoring: a, llm: createFakeLlm({ config: loadLlmConfig({}), answer }), config: DEFAULT_CONFIG });
  const open = () => graph.queueEntry.filter((e) => !e.resolved).map((e) => e.reason);
  const row = (id: string) => graph.studyItem.find((s) => s.id === id)!;
  const levelsOf = (id: string) => graph.levelCandidate.filter((l) => l.studyItemId === id && !l.retired).map((l) => [l.level, l.kind]);
  return { graph, hanabira, tanos, alone, propose, run, open, row, levelsOf, tanosProvenance };
};

describe("merge proposals", () => {
  it("keeps the hanabira point, adds the Tanos level as a List Level Candidate and Retires the Tanos point", async () => {
    const w = world();
    await w.propose(w.tanos);
    expect(await w.run()).toEqual([{ outcome: "approved" }]);
    expect(w.levelsOf(w.hanabira)).toEqual([["N4", "list"], ["N3", "list"]]);
    expect(w.row(w.tanos).retired).toBe(true);
    expect(w.row(w.hanabira).retired).toBe(false);
    expect(w.open()).toEqual([]);
  });

  it("records the Tanos list in the new candidate's Provenance, and who retired the point", async () => {
    const w = world();
    await w.propose(w.tanos);
    await w.run();
    const added = w.graph.levelCandidate.find((l) => l.studyItemId === w.hanabira && l.level === "N3")!;
    const provenance = w.graph.provenance.find((p) => p.id === added.provenanceId)!;
    expect(provenance.inputs).toEqual([w.tanosProvenance]);
    expect(w.graph.approvalDecision.filter((d) => d.recordId === w.tanos)).toMatchObject([{ outcome: "retired", decider: { kind: "reviewer" } }]);
  });

  it("changes nothing when the proposal is rejected, and a Tanos point with no match stays", async () => {
    const w = world();
    await w.propose(w.tanos);
    await w.run(answering({ fail: ["one-meaning"] }));
    expect(w.row(w.tanos).retired).toBe(false);
    expect(w.levelsOf(w.hanabira)).toEqual([["N4", "list"]]);
    await w.propose(null);
    expect(await w.run()).toEqual([{ outcome: "approved" }]);
    expect(w.row(w.alone).retired).toBe(false);
    expect(w.open()).toEqual([]);
  });

  it("sends a proposal the reviewer is unsure about to the supervisor and merges nothing", async () => {
    const w = world();
    await w.propose(w.tanos);
    await w.run(answering({ confidence: 0.2 }));
    expect(w.row(w.tanos).retired).toBe(false);
    expect(w.open()).toEqual(["escalated"]);
  });

  it("does not repeat a level the point already has, or retire twice, when it runs again", async () => {
    const w = world();
    await w.propose(w.tanos);
    await w.run();
    await w.propose(w.tanos);
    await w.run();
    expect(w.open()).toEqual([]);
    expect(w.levelsOf(w.hanabira)).toEqual([["N4", "list"], ["N3", "list"]]);
    expect(w.graph.approvalDecision.filter((d) => d.recordId === w.tanos)).toHaveLength(1);
  });

  it("refuses a proposal that names a point that is not a Grammar Point", async () => {
    const w = world();
    await w.propose(randomUUID());
    await expect(w.run()).rejects.toThrow(/no Grammar Point/);
  });
});
