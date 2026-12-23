import { describe, expect, it } from "vitest";
import type { StudyItemId } from "@ibbun/shared";
import { createFakeContentGraph, emptyGraph } from "./testing.ts";
import { matchTier } from "./read.ts";

const life = (approval: "approved" | "draft" = "approved") => ({ approval, retired: false, provenanceId: "00000000-0000-4000-8000-0000000000f0" });
const GP = "00000000-0000-4000-8000-000000000001" as StudyItemId;
const SENTENCE = "00000000-0000-4000-8000-000000000002";

type Explanation = [id: string, text: string, approval?: "approved" | "draft", grammarPointId?: string];

const graphWith = (exampleApproval: "approved" | "draft", explanations: Explanation[]) => {
  const graph = emptyGraph();
  graph.studyItem.push({ id: GP, type: "grammar_point", ...life() });
  graph.grammarPoint.push({ studyItemId: GP, title: "〜てしまう", forms: [], formation: [], register: "neutral", meaning: "to finish", notes: null, matcherRule: null });
  graph.sentence.push({ id: SENTENCE, text: "食べてしまった。", translationEn: null, tokens: [], unlevelledWordCount: 0, ...life() });
  graph.example.push({ id: "00000000-0000-4000-8000-000000000003", sentenceId: SENTENCE, studyItemId: GP, spanStart: 0, spanEnd: 1, targetSenseId: null, hint: null, comprehensionQuestion: null, ...life(exampleApproval) });
  for (const [id, text, approval, grammarPointId = GP] of explanations) graph.japaneseExplanation.push({ id, wordSenseId: null, grammarPointId, text, ...life(approval) });
  return createFakeContentGraph(graph);
};

describe("matchTier", () => {
  it("ranks an exact match before a prefix before a match inside, and none at all last", () => {
    expect([matchTier("Taberu", "taberu"), matchTier("taberu", "tabe"), matchTier("otaberu", "tabe"), matchTier("nomu", "tabe")]).toEqual([0, 1, 2, null]);
  });
});

describe("a Grammar Point's page and path item", () => {
  it("shows the newest of its Japanese Explanations", async () => {
    const cg = graphWith("approved", [["00000000-0000-4000-8000-00000000000a", "古い説明。"], ["00000000-0000-4000-8000-00000000000b", "新しい説明。"]]);
    expect((await cg.studyItem(GP))?.item).toMatchObject({ japaneseExplanation: "新しい説明。" });
  });

  it("shows neither a draft Japanese Explanation nor another Grammar Point's", async () => {
    const cg = graphWith("approved", [
      ["00000000-0000-4000-8000-00000000000a", "下書き。", "draft"],
      ["00000000-0000-4000-8000-00000000000b", "別の文法。", "approved", "00000000-0000-4000-8000-000000000009"],
    ]);
    expect((await cg.studyItem(GP))?.item).toMatchObject({ japaneseExplanation: null });
  });

  it("is suspended while its only Example is a draft", async () => {
    const cg = graphWith("draft", [["00000000-0000-4000-8000-00000000000a", "説明。"]]);
    expect((await cg.pathItems()).find((p) => p.id === GP)).toMatchObject({ suspended: true });
    const approved = graphWith("approved", [["00000000-0000-4000-8000-00000000000a", "説明。"]]);
    expect((await approved.pathItems()).find((p) => p.id === GP)).toMatchObject({ suspended: false });
  });
});
