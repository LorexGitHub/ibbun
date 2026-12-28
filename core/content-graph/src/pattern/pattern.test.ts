import { describe, expect, it } from "vitest";
import { glossOf, patternOf } from "./index.ts";

describe("patternOf", () => {
  it.each([
    ["〜てしまう", "てしまう"],
    ["～より", "より"],
    ["ながら", "ながら"],
    ["〜に (destination)", "に"],
    ["何でも（なんでも）", "何でも"],
    ["いちばん～", "いちばん"],
    ["～？それとも～？", "それとも"],
    ["～っけ？", "っけ"],
  ])("takes the marks and notes off %s", (title, pattern) => expect(patternOf(title)).toBe(pattern));

  it.each([
    ["Verb て いる ところ", "ているところ"],
    ["Verb-たいです", "たいです"],
    ["Verb る ところ", "ところ"],
    ["Verbる べからず", "べからず"],
    ["V-るの", "の"],
    ["Vます-stem + に行く", "に行く"],
    ["Verb ます-stem + に来ます", "に来ます"],
    ["な-Adjective stem + に + Verb", "に"],
    ["い-Adjective く + Verb", "く"],
    ["Noun + あっての + Noun", "あっての"],
    ["N+ばかり", "ばかり"],
    ["何（なん）＋ counter", "何"],
    ["A。それで B。", "それで"],
    ["文A。そのうえ 文B。", "そのうえ"],
  ])("takes the English out of %s", (title, pattern) => expect(patternOf(title)).toBe(pattern));

  it.each([
    ["〜ば 〜ほど", "ば〜ほど"],
    ["Noun といい Noun といい", "といい〜といい"],
    ["～たり、～たりする", "たり〜たりする"],
    ["～ことは…が", "ことは〜が"],
    ["Verb ようか Verbるまいか", "ようか〜まいか"],
    ["～ばかりか (〜bakarika) ～も", "ばかりか〜も"],
  ])("keeps the gap inside %s", (title, pattern) => expect(patternOf(title)).toBe(pattern));

  it.each([
    ["Noun ごとき / Noun ごとく", "ごとき"],
    ["〜くない／〜くないです", "くない"],
    ["じゃあ・では", "じゃあ"],
  ])("prints the first of the forms in %s", (title, pattern) => expect(patternOf(title)).toBe(pattern));

  it("keeps a title that is nothing but marks, so no card is blank", () => expect(patternOf("〜")).toBe("〜"));
});
describe("glossOf", () => {
  it.each([
    ["Express 'anywhere' or 'everywhere' in Japanese.", "anywhere, everywhere"],
    ["An invitation or suggestion; 'won't you', 'why don't you', 'shall we'.", "won't you, why don't you, shall we"],
    ["Expresses that something is 'just'; 'just', 'merely.'", "just, merely"],
    ["Expresses negative potential; 'it doesn't seem like...'.", "it doesn't seem like..."],
  ])("takes the translations quoted in %s", (meaning, gloss) => expect(glossOf(meaning)).toBe(gloss));

  it.each([
    ["Indicates the direct object of a verb.", "the direct object of a verb"],
    ["Used to express that something is unbearable.", "something is unbearable"],
    ["In place of; instead of", "In place of; instead of"],
    ["the learner's own pace", "the learner's own pace"],
    ["Used to ", "Used to "],
  ])("takes the opening words off %s", (meaning, gloss) => expect(glossOf(meaning)).toBe(gloss));
});
