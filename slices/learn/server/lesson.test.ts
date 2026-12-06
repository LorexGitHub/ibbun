import { describe, expect, it } from "vitest";
import type { Example } from "@ibbun/content-graph";
import { lessonOf } from "./lesson.ts";
import type { TaughtPage } from "./prompt.ts";

const example = { sentence: { text: "ねこがいる。", translationEn: "There is a cat." } } as Example;

const point = (over: object = {}) =>
  ({
    item: {
      id: "g",
      type: "grammar_point",
      title: "〜がいる",
      meaning: "there is",
      formation: ["N + がいる", "N + が + いる"],
      forms: [
        { text: "がいます", register: "polite" },
        { text: "がいる", register: "casual" },
        { text: "がいるよ", register: "casual" },
      ],
      register: "neutral",
      japaneseExplanation: "生き物がそこにいる。",
      notes: null,
      ...over,
    },
    examples: [],
    links: [],
    attribution: {},
  }) as unknown as TaughtPage;

describe("a lesson", () => {
  it("teaches a Grammar Point's meaning, formation, casual forms and one Example", () => {
    expect(lessonOf(point(), example)).toEqual({
      studyItemId: "g",
      title: "〜がいる",
      meaning: "there is",
      formation: ["N + がいる", "N + が + いる"],
      casualForms: ["がいる", "がいるよ"],
      notes: null,
      japaneseExplanation: "生き物がそこにいる。",
      example: { japanese: "ねこがいる。", translationEn: "There is a cat." },
    });
  });

  it("has no casual form when the Grammar Point has only polite ones, and carries its notes", () => {
    const lesson = lessonOf(point({ forms: [{ text: "ます", register: "polite" }], notes: "for living things" }), example);
    expect(lesson.casualForms).toEqual([]);
    expect(lesson.notes).toBe("for living things");
  });
});
