import { describe, expect, it } from "vitest";
import { columnsOf, patternOf } from "./pattern.ts";

describe("patternOf", () => {
  it.each([
    ["〜てしまう", "てしまう"],
    ["～より", "より"],
    ["〜に (destination)", "に"],
    ["〜で（場所）", "で"],
    ["いちばん～", "いちばん"],
    ["〜ば 〜ほど", "ば〜ほど"],
    ["ながら", "ながら"],
  ])("prints %s on a card as %s", (title, pattern) => expect(patternOf(title)).toBe(pattern));

  it("keeps a title that is nothing but marks, so no card is blank", () => expect(patternOf("〜")).toBe("〜"));
});

describe("columnsOf", () => {
  it.each([
    ["を", ["を"]],
    ["てください", ["てください"]],
    ["ことがある", ["ことがある"]],
    ["たことがある", ["たことが", "ある"]],
    ["ことができます", ["ことがで", "きます"]],
    ["てもいいですか", ["てもいい", "ですか"]],
    ["に限ったことではない", ["に限ったこ", "とではない"]],
    ["といったらありはしない", ["といった", "らありは", "しない"]],
  ])("sets %s in upright columns, right to left", (pattern, columns) => expect(columnsOf(pattern)).toEqual(columns));
});
