import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { contentGraphIn, nextPassageIn } from "./memory.ts";
import { headword } from "./read.ts";
import { TRIAL_WORDS } from "./trial/texts.ts";

const HAS_KANJI = /[㐀-鿿々]/u;

const passages = async () => {
  const memory = createMemory();
  const graph = contentGraphIn(memory);
  return Promise.all(Array.from({ length: 5 }, async () => (await graph.readingPassage(nextPassageIn(memory)))!));
};

describe("the content a trial holds in memory", () => {
  it("is one graph per memory", () => {
    const memory = createMemory();
    expect(contentGraphIn(memory)).toBe(contentGraphIn(memory));
    expect(contentGraphIn(createMemory())).not.toBe(contentGraphIn(memory));
  });

  it("offers the ten N5 Grammar Points, each with Examples to teach and review", async () => {
    const graph = contentGraphIn(createMemory());
    const points = await graph.levelList("N5", "grammar_point");
    expect(points).toHaveLength(10);
    for (const { id } of points) expect((await graph.studyItem(id))!.examples).toHaveLength(2);
  });

  it("hands out five different texts, then starts again", async () => {
    const memory = createMemory();
    const ids = Array.from({ length: 6 }, () => nextPassageIn(memory));
    expect(new Set(ids.slice(0, 5)).size).toBe(5);
    expect(ids[5]).toBe(ids[0]);
    expect((await passages()).map((p) => p.title)).toEqual(["日曜日の公園", "雨の日", "日本語の本", "山の写真", "朝ご飯"]);
  });

  it("uses every one of the ten Grammar Points in every text, so any batch is found in it", async () => {
    const points = (await contentGraphIn(createMemory()).levelList("N5", "grammar_point")).map((p) => p.id).sort();
    for (const passage of await passages()) {
      expect([...new Set(passage.sentences.flatMap((s) => s.grammarPoints.map((g) => g.grammarPointId)))].sort()).toEqual(points);
    }
  });

  it("translates each sentence and splits it into tokens that rebuild it", async () => {
    const [park] = await passages();
    expect(park!.sentences.map((s) => s.text)).toEqual([
      "わたしは学生です。",
      "日曜日、友だちと公園に行きます。",
      "公園でサンドイッチを食べます。",
      "犬がいます。",
      "友だちも犬が好きです。",
      "これはだれの犬ですか。",
      "わかりません。",
    ]);
    expect(park!.sentences[0]!.translationEn).toBe("I am a student.");
    for (const { sentences } of await passages()) {
      for (const s of sentences) for (const t of s.tokens) expect(s.text.slice(t.start, t.end)).toBe(t.surface);
    }
  });

  it("knows how each word sounds as written, and what it means by its dictionary form", async () => {
    const graph = contentGraphIn(createMemory());
    const all = (await passages()).flatMap((p) => p.sentences);
    const [, going] = all;
    expect(going!.tokens.map((t) => t.reading).join("")).toBe("にちようび、ともだちとこうえんにいきます。");
    expect(going!.tokens.map((t) => t.lemma)).toEqual(["日曜日", "、", "友だち", "と", "公園", "に", "行く", "。"]);
    const verb = going!.words.at(-1)!;
    expect(headword((await graph.word(verb.wordId))!)).toBe("行く");
    expect(await graph.word(verb.wordId)).toMatchObject({ level: "N5", forms: [{ text: "行く" }], readings: [{ text: "いく" }], senses: [{ glosses: ["to go"] }] });
    for (const s of all) for (const t of s.tokens) expect(t.reading).not.toMatch(HAS_KANJI);
    for (const s of all) for (const t of s.tokens) if (HAS_KANJI.test(t.surface)) expect(TRIAL_WORDS).toHaveProperty(t.surface);
  });

  it("keeps one entry for a word met in two forms or already in the dictionary", async () => {
    const all = (await passages()).flatMap((p) => p.sentences);
    const idsOf = (surface: string) => new Set(all.flatMap((s) => s.words.filter((w) => s.text.slice(w.start, w.end) === surface).map((w) => w.wordId)));
    expect(idsOf("飲みます")).toEqual(idsOf("飲み"));
    expect(idsOf("友だち").size).toBe(1);
    const [mountain] = idsOf("山");
    expect((await contentGraphIn(createMemory()).word(mountain!))!.senses[0]!.partsOfSpeech).toEqual(["n"]);
  });

  it("leaves no word in the list that no text uses", async () => {
    const used = new Set((await passages()).flatMap((p) => p.sentences.flatMap((s) => s.tokens.map((t) => t.surface))));
    expect(Object.keys(TRIAL_WORDS).filter((surface) => !used.has(surface))).toEqual([]);
  });
});
