import { describe, expect, it } from "vitest";
import { sentencesOf } from "./sentences.ts";

describe("sentencesOf", () => {
  it("cuts after each full stop, question mark and exclamation mark", () => {
    expect(sentencesOf("ゆきはパンを食べる。たろうは来た！どこへ行く？")).toEqual(["ゆきはパンを食べる。", "たろうは来た！", "どこへ行く？"]);
  });

  it("cuts at line breaks and drops blank lines", () => {
    expect(sentencesOf("あ\n\n  い。\nう")).toEqual(["あ", "い。", "う"]);
  });

  it("keeps a quoted sentence inside the sentence that carries it", () => {
    expect(sentencesOf("「ここで食べてもいいですか。」と言った。次の文。")).toEqual(["「ここで食べてもいいですか。」と言った。", "次の文。"]);
  });

  it("cuts after a quote that ends the sentence", () => {
    expect(sentencesOf("ゆきは言った。「はい。」たろうは笑った。")).toEqual(["ゆきは言った。", "「はい。」", "たろうは笑った。"]);
  });

  it("keeps a closing bracket with its sentence", () => {
    expect(sentencesOf("ゆきは来た（たろうも）。次。")).toEqual(["ゆきは来た（たろうも）。", "次。"]);
  });

  it("returns nothing for blank text", () => {
    expect(sentencesOf(" \n ")).toEqual([]);
  });
});
