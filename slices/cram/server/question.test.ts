import { describe, expect, it } from "vitest";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { grade } from "@ibbun/content-graph/grade";
import { exampleAfter, questionFor } from "./question.ts";

const { graph, ids } = n5Fixture();
const content = createFakeContentGraph(graph);
const page = async (id: string) => (await content.studyItem(id as never))!;

const DESU = ids.grammar["〜です"]!;

describe("questionFor", () => {
  it("blanks a Grammar Point's target in its Example and asks for the missing Japanese", async () => {
    const p = await page(DESU);
    const cards = [{ studyItemId: DESU, pattern: "です", meaning: "to be" }];
    const q = questionFor(p, exampleAfter(p)!, cards);
    expect(q).toMatchObject({ studyItemId: DESU, sentence: { before: "わたしは学生", target: "です", after: "。" }, translationEn: "I am a student.", cards });
    expect(q.facets.map((f) => f.facet)).toEqual(["japanese"]);
    expect(grade(q.facets[0]!.answerData, "です")).toMatchObject({ outcome: "pass" });
  });
});

describe("exampleAfter", () => {
  it("is the Example after the one given, wrapping round", async () => {
    const p = await page(DESU);
    const first = exampleAfter(p)!;
    const second = exampleAfter(p, first.id)!;
    expect(second.id).not.toBe(first.id);
    expect(exampleAfter(p, second.id)!.id).toBe(first.id);
  });

  it("is the first when the one given is not on the page", async () => {
    const p = await page(DESU);
    expect(exampleAfter(p, "nope")).toEqual(exampleAfter(p));
  });

  it("is nothing for a Grammar Point with no approved Example", async () => {
    expect(exampleAfter({ ...(await page(DESU)), examples: [] })).toBeUndefined();
  });
});
