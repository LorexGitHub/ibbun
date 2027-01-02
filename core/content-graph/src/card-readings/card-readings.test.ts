import { describe, expect, it } from "vitest";
import { withReadings } from "./index.ts";
import readings from "./readings.json" with { type: "json" };

const shown = (text: string) =>
  withReadings(text)
    .map(({ text, reading }) => (reading ? `${text}[${reading}]` : text))
    .join("");

describe("withReadings", () => {
  it.each([
    ["必ずしも / Statement / とは限らない", "必[かなら]ずしも / Statement / とは限[かぎ]らない"],
    ["聞くに堪える", "聞[き]くに堪[た]える"],
    ["Verb-て形 + いる + 間に", "Verb-て形[けい] + いる + 間[あいだ]に"],
    ["風邪気味", "風邪[かぜ]気味[ぎみ]"],
    ["Noun + の下で", "Noun + の下[もと]で"],
    ["used with living things", "used with living things"],
    ["", ""],
  ])("reads %s", (text, expected) => {
    expect(shown(text)).toBe(expected);
  });

  it("leaves a phrase it does not know, or whose reading depends on the card, plain", () => {
    expect(withReadings("鯨だ")).toEqual([{ text: "鯨だ" }]);
    expect(withReadings("方")).toEqual([{ text: "方" }]);
  });

  it("gives every phrase of its list back whole, with a hiragana reading over each kanji", () => {
    for (const marked of readings) {
      const phrase = marked.replace(/\[[^\]]+\]/gu, "");
      expect(shown(phrase)).toBe(marked);
      for (const { text, reading } of withReadings(phrase)) expect(reading ?? "", text).toMatch(/\p{Script=Han}/u.test(text) ? /^[ぁ-ゖー]+$/u : /^$/u);
    }
  });
});
