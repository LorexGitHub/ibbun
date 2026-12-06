import { describe, expect, it } from "vitest";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { grade } from "@ibbun/content-graph/grade";
import { questionFor } from "./question.ts";

const { graph, ids } = n5Fixture();
const content = createFakeContentGraph(graph);
const page = async (id: string) => (await content.studyItem(id as never))!;

describe("questionFor", () => {
  it("blanks a Grammar Point's target in its Example and asks for the missing Japanese", async () => {
    const q = questionFor(await page(ids.grammar["〜です"]!))!;
    expect(q.sentence).toEqual({ before: "わたしは学生", target: "です", after: "。" });
    expect(q.translationEn).toBe("I am a student.");
    expect(q.facets.map((f) => f.facet)).toEqual(["japanese"]);
    expect(grade(q.facets[0]!.answerData, "です")).toMatchObject({ outcome: "pass" });
  });

  it("answers null for a Word and a Kanji: Cram practises Grammar Points only", async () => {
    expect(questionFor(await page(ids.words["山"]!))).toBeNull();
    expect(questionFor(await page(ids.kanji["山"]!))).toBeNull();
  });

  it("rotates to the Example after the one given, wrapping round", async () => {
    const p = await page(ids.grammar["〜です"]!);
    const first = questionFor(p)!;
    const second = questionFor(p, first.exampleId)!;
    expect(second.exampleId).not.toBe(first.exampleId);
    expect(questionFor(p, second.exampleId)!.exampleId).toBe(first.exampleId);
  });

  it("starts from the first Example when the one given is not on the page", async () => {
    const p = await page(ids.grammar["〜です"]!);
    expect(questionFor(p, "nope")!.exampleId).toBe(questionFor(p)!.exampleId);
  });

  it("answers null for a Grammar Point with no approved Example", async () => {
    const p = await page(ids.grammar["〜です"]!);
    expect(questionFor({ ...p, examples: [] })).toBeNull();
  });

  it("answers null for a Listening Clip, which the listening slice practises", async () => {
    const p = await page(ids.grammar["〜です"]!);
    expect(questionFor({ ...p, item: { type: "listening_clip", id: p.item.id, level: "N5", kind: "sentence" } })).toBeNull();
  });
});
