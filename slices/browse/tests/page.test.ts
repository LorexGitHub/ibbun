import { parsed } from "./parsed.ts";
import { describe, expect, it } from "vitest";
import type { Attribution, StudyItemPage, StudyItemSummary } from "@ibbun/content-graph";
import { StudyItemId } from "@ibbun/shared";
import { creditsOf, itemPageOf, summaryOf } from "../server/page.ts";

const id = (n: number) => parsed(StudyItemId, `00000058-0000-7000-8000-${n.toString().padStart(12, "0")}`);
const learner = { locked: false, introduced: false, mastery: "new" } as const;

const credit = (over: Partial<Attribution[number]>): Attribution[number] => ({
  licence: "cc-by-2.0-fr", licenceName: "CC BY 2.0 FR", dataset: "Tatoeba", author: "CK", url: "https://tatoeba.org/sentences/show/1", inline: true, ...over,
});

describe("creditsOf", () => {
  it("keeps only credits shown beside the content, as author and dataset with a link", () => {
    expect(creditsOf([credit({}), credit({ inline: false, author: "someone else" })])).toEqual([{ text: "CK · Tatoeba", href: "https://tatoeba.org/sentences/show/1" }]);
  });

  it("falls back to the licence name, and leaves out the link when there is none", () => {
    expect(creditsOf([credit({ dataset: null, author: null, url: null })])).toEqual([{ text: "CC BY 2.0 FR" }]);
  });

  it("treats an empty dataset as given, not as missing", () => {
    expect(creditsOf([credit({ dataset: "" })])).toEqual([{ text: "CK", href: "https://tatoeba.org/sentences/show/1" }]);
  });
});

const summary = (over: Partial<StudyItemSummary> = {}): StudyItemSummary => ({ id: id(1), type: "grammar_point", level: "N5", label: "〜は", reading: null, meaning: "topic marker", ...over });

describe("summaryOf", () => {
  it("keeps a Grammar Point's line, and drops a Kanji or a Word", () => {
    expect(summaryOf(summary())).toEqual({ id: id(1), type: "grammar_point", level: "N5", label: "〜は", reading: null, meaning: "topic marker" });
    expect(summaryOf(summary({ type: "word" }))).toBeNull();
    expect(summaryOf(summary({ type: "kanji" }))).toBeNull();
  });
});

describe("itemPageOf", () => {
  const point: StudyItemPage = {
    item: {
      type: "grammar_point", id: id(1), level: null, title: "〜ます", forms: [{ text: "ます", register: "polite" }], formation: ["V-stem", "ます"],
      register: "polite", meaning: "polite ending", japaneseExplanation: "ていねい。", notes: "Use with strangers.",
    },
    examples: [],
    links: [],
    attribution: [],
  };

  it("shows the point's pattern, forms, formation, register, meaning, explanation and notes, with the Learner's own state", () => {
    expect(itemPageOf(point, { locked: true, introduced: true, mastery: "young" })).toEqual({
      id: id(1), level: null, locked: true, introduced: true, mastery: "young",
      detail: { title: "〜ます", forms: [{ text: "ます", register: "polite" }], formation: ["V-stem", "ます"], register: "polite", meaning: "polite ending", japaneseExplanation: "ていねい。", notes: "Use with strangers." },
      examples: [], related: [], credits: [],
    });
  });

  it("shows nothing for a Kanji, a Word or a Listening Clip", () => {
    const clip: StudyItemPage = { ...point, item: { type: "listening_clip", id: id(2), level: "N5", kind: "sentence" } };
    const kanji: StudyItemPage = {
      ...point,
      item: { type: "kanji", id: id(3), level: "N5", literal: "日", meanings: [], onReadings: [], kunReadings: [], grade: null, frequency: null, strokeCount: 4, components: [], strokes: [], knownWrongMeanings: [] },
    };
    expect(itemPageOf(clip, learner)).toBeNull();
    expect(itemPageOf(kanji, learner)).toBeNull();
  });

  it("links only the Grammar Points it relates to, with the comparison, and drops other links", () => {
    const related = summary({ id: id(5), label: "〜ません" });
    const page = itemPageOf(
      {
        ...point,
        links: [
          { kind: "relates_to", relation: "contrast", comparison: "negative", grammarPoint: related },
          { kind: "relates_to", relation: "see_also", comparison: null, grammarPoint: summary({ id: id(6), type: "word" }) },
          { kind: "contains_kanji", position: 0, kanji: summary({ type: "kanji" }) },
          { kind: "voices", position: 0, speaker: "女", voice: "v", audioKey: null, sentence: { id: "s", text: "t", translationEn: null, tokens: [], audio: null, attribution: [] } },
        ],
      },
      learner,
    );
    expect(page?.related).toEqual([{ summary: summaryOf(related), note: "negative" }]);
  });

  it("shows each Example with its translation and the credits it owes", () => {
    const sentence = { id: "s1", text: "私は学生です。", translationEn: "I am a student.", tokens: [], audio: null, attribution: [credit({})] };
    const example = { id: "e1", sentence, target: { start: 1, end: 2 }, targetSenseId: null, hint: null, comprehensionQuestion: null, accepted: [], alternates: [], knownWrong: [], attribution: [credit({})] };
    expect(itemPageOf({ ...point, examples: [example], attribution: [credit({ author: "page author" })] }, learner)).toMatchObject({
      examples: [{ id: "e1", text: "私は学生です。", translation: "I am a student.", credits: [{ text: "CK · Tatoeba", href: "https://tatoeba.org/sentences/show/1" }] }],
      credits: [{ text: "page author · Tatoeba" }],
    });
  });
});
