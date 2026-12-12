import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import type { MatcherRule } from "@ibbun/content-graph/authoring";
import { TextPlan, itemLabel, passageUnit, questionFailures, questionLines, sentenceLines, textItems } from "./passages.ts";

const world = () => {
  const graph = emptyGraph();
  const a = createFakeAuthoring(graph);
  graph.provenance.push({ id: "p1", source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const ok = { approval: "approved" as const, retired: false, provenanceId: "p1" };
  const word = (forms: string[], readings: string[] = []) => {
    const id = randomUUID();
    graph.studyItem.push({ id, type: "word", ...ok });
    graph.word.push({ studyItemId: id, priorityTags: [], usuallyKana: false });
    forms.forEach((text, position) => graph.wordForm.push({ id: randomUUID(), wordId: id, position, text, ...ok }));
    readings.forEach((text, position) => graph.wordReading.push({ id: randomUUID(), wordId: id, position, text, pitchAccent: null, ...ok }));
    return id;
  };
  const kanji = (literal: string | null) => {
    const id = randomUUID();
    graph.studyItem.push({ id, type: "kanji", ...ok });
    if (literal) graph.kanji.push({ studyItemId: id, literal, meanings: [], onReadings: [], kunReadings: [], grade: null, frequency: null, strokeCount: 1, components: [], strokes: [], knownWrongMeanings: [] });
    return id;
  };
  const point = (rule: MatcherRule | null) => {
    const id = randomUUID();
    graph.studyItem.push({ id, type: "grammar_point", ...ok });
    graph.grammarPoint.push({ studyItemId: id, title: "〜を飲む", forms: [], formation: [], register: "neutral", meaning: "to drink something", notes: null, matcherRule: rule });
    return id;
  };
  return { graph, a, word, kanji, point };
};

describe("textItems", () => {
  it("reads a Grammar Point by its Matcher Rule, and leaves one without a rule out", async () => {
    const w = world();
    const rule: MatcherRule = { pattern: [{ lemma: "飲む" }] };
    expect(await textItems(w.a, [w.point(rule), w.point(null)])).toEqual([{ type: "grammar_point", id: expect.any(String), rule, title: "〜を飲む" }]);
  });

  it("leaves out a Word or a Kanji: only Grammar Points are required items", async () => {
    const w = world();
    expect(await textItems(w.a, [w.word(["水"]), w.kanji("水")])).toEqual([]);
  });

  it("skips Study Items it does not know", async () => {
    const w = world();
    expect(await textItems(w.a, [randomUUID()])).toEqual([]);
  });

  it("names a Grammar Point for the reviewer", async () => {
    const w = world();
    const [item] = await textItems(w.a, [w.point({ pattern: [{ lemma: "飲む" }] })]);
    expect(itemLabel(item!)).toBe("Grammar Point 〜を飲む");
  });
});

describe("questionFailures", () => {
  const good = { choices: ["a", "b", "c", "d"], answer: 2 };
  const checks = (questions: Parameters<typeof questionFailures>[0]) => questionFailures(questions).map((f) => f.message);

  it("accepts two questions with four different choices and an answer among them", () => {
    expect(checks([good, { choices: ["a", "b", "c", "d"], answer: 0 }])).toEqual([]);
    expect(checks([good, { choices: ["a", "b", "c", "d"], answer: 3 }])).toEqual([]);
  });

  it("names the number of questions when it is not 2", () => {
    expect(checks([good])).toEqual(["There are 1 questions, not 2."]);
    expect(checks([good, good, good])).toEqual(["There are 3 questions, not 2."]);
  });

  it("names the question whose choices are not four different ones", () => {
    expect(checks([good, { choices: ["a", "b", "c"], answer: 0 }])).toEqual(["Question 2 needs four different choices."]);
    expect(checks([{ choices: ["a", "a", "c", "d"], answer: 0 }, good])).toEqual(["Question 1 needs four different choices."]);
    expect(checks([good, { choices: ["a", "b", "c", "d", "e"], answer: 0 }])).toEqual(["Question 2 needs four different choices."]);
  });

  it("rejects an answer that points outside the choices", () => {
    expect(checks([good, { choices: ["a", "b", "c", "d"], answer: 4 }])).toEqual(["Question 2 needs four different choices."]);
    expect(checks([good, { choices: ["a", "b", "c", "d"], answer: -1 }])).toEqual(["Question 2 needs four different choices."]);
  });
});

describe("TextPlan", () => {
  const ok = { givenIds: ["a"], length: { min: 0, max: 100_000 } };

  it("accepts a plan at its bounds", () => {
    expect(TextPlan.safeParse(ok).success).toBe(true);
    expect(TextPlan.safeParse({ ...ok, givenIds: Array.from({ length: 500 }, () => "x".repeat(100)) }).success).toBe(true);
  });

  it.each([
    ["an empty id", { ...ok, givenIds: [""] }],
    ["an id over 100 characters", { ...ok, givenIds: ["x".repeat(101)] }],
    ["more than 500 ids", { ...ok, givenIds: Array.from({ length: 501 }, () => "x") }],
    ["a negative length", { ...ok, length: { min: -1, max: 10 } }],
    ["a fractional length", { ...ok, length: { min: 1.5, max: 10 } }],
    ["a length over 100000", { ...ok, length: { min: 0, max: 100_001 } }],
    ["a minimum over 100000", { ...ok, length: { min: 100_001, max: 100_001 } }],
    ["an unknown key", { ...ok, extra: 1 }],
  ])("refuses %s", (_, plan) => {
    expect(TextPlan.safeParse(plan).success).toBe(false);
  });
});

describe("what the reviewer is shown of a passage", () => {
  it("numbers each question and names its correct and wrong choices", () => {
    expect(questionLines([{ question: "誰？", choices: ["a", "b", "c", "d"], answer: 1 }, { question: "何？", choices: ["w", "x", "y", "z"], answer: 0 }])).toBe(
      "1. 誰？\n   correct: b\n   wrong: a / c / d\n2. 何？\n   correct: w\n   wrong: x / y / z",
    );
  });

  it("puts the speaker before a dialogue line and none for a missing translation", async () => {
    const graph = emptyGraph();
    const a = createFakeAuthoring(graph);
    const life = { approval: "draft" as const, retired: false, provenanceId: "p1" };
    const rp = randomUUID();
    const ids = { s1: randomUUID(), s2: randomUUID() };
    graph.readingPassage.push({ id: rp, title: "t", form: "dialogue", comprehensionQuestions: [], ...life });
    for (const [n, position, speaker, translationEn] of [["s2", 2, null, "Bye."], ["s1", 1, "男", null]] as const) {
      graph.sentence.push({ id: ids[n], text: n === "s1" ? "やあ。" : "じゃあ。", translationEn, tokens: [], unlevelledWordCount: 0, ...life });
      graph.passageContainsSentence.push({ id: randomUUID(), passageId: rp, sentenceId: ids[n], position, speaker, ...life });
    }
    const unit = await passageUnit(a, rp);
    expect(unit!.lines.map(({ sentence }) => sentence.id)).toEqual([ids.s1, ids.s2]);
    expect(sentenceLines(unit!.lines)).toBe("男: やあ。 (none)\nじゃあ。 (Bye.)");
  });

  it("leaves out a Grammar Point whose fields are gone", async () => {
    const graph = emptyGraph();
    const a = createFakeAuthoring(graph);
    const gp = randomUUID();
    graph.studyItem.push({ id: gp, type: "grammar_point", approval: "approved", retired: false, provenanceId: "p1" });
    expect(await textItems(a, [gp])).toEqual([]);
  });
});
