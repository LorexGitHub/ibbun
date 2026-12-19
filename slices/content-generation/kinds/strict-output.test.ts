import { describe, expect, it } from "vitest";
import { ExampleSentences } from "./example-sentence/index.ts";
import { Explanation } from "./explanation/index.ts";
import { PracticePassage } from "./practice-text/index.ts";
import { BatchTextOutput } from "./batch-text/prompt/index.ts";

const sentence = { text: "毎日ご飯を食べます。", translationEn: "I eat daily.", target: "ます", targetReading: "ます", hint: null };
const line = { text: "ゆきはパンを食べる。", translationEn: "Yuki eats bread." };
const reading = { title: "かいもの", text: "ゆきはパンを食べる。" };

type Schema = { safeParse: (value: unknown) => { success: boolean } };

const cases: Array<[string, Schema, object, object]> = [
  ["Example Sentences", ExampleSentences, { sentences: [sentence] }, { extra: 1 }],
  ["an Example Sentence", ExampleSentences, { sentences: [sentence] }, { sentences: [{ ...sentence, extra: 1 }] }],
  ["an Explanation", Explanation, { text: "せつめい。" }, { extra: 1 }],
  ["a Practice Text passage", PracticePassage, { title: "しごと", sentences: [line] }, { extra: 1 }],
  ["a Practice Text line", PracticePassage, { title: "しごと", sentences: [line] }, { sentences: [{ ...line, extra: 1 }] }],
  ["a Batch Text", BatchTextOutput, reading, { extra: 1 }],
];

describe("what the model may answer", () => {
  it.each(cases)("accepts %s as written", (_, schema, valid) => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it.each(cases)("rejects %s with a key it was not asked for", (_, schema, valid, extra) => {
    expect(schema.safeParse({ ...valid, ...extra }).success).toBe(false);
  });

  it.each([
    ["an Explanation of 1001 characters", Explanation, { text: "あ".repeat(1001) }],
    ["a blank Explanation", Explanation, { text: "  " }],
    ["a Practice Text passage of 201 lines", PracticePassage, { title: "しごと", sentences: Array.from({ length: 201 }, () => line) }],
    ["a Batch Text of 4001 characters", BatchTextOutput, { ...reading, text: "あ".repeat(4001) }],
    ["a Batch Text with a blank title", BatchTextOutput, { ...reading, title: " " }],
    ["six Example Sentences", ExampleSentences, { sentences: Array.from({ length: 6 }, () => sentence) }],
    ["an Example Sentence with a blank hint", ExampleSentences, { sentences: [{ ...sentence, hint: "" }] }],
  ])("rejects %s", (_, schema, answer) => {
    expect(schema.safeParse(answer).success).toBe(false);
  });
});
