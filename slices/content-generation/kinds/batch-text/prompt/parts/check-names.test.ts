import { describe, expect, it } from "vitest";
import { unproven } from "./check-names.ts";
import type { Name } from "./schema.ts";

const entry = (keb: string, reb: string, type = "&masc;") => `<entry><k_ele><keb>${keb}</keb></k_ele><r_ele><reb>${reb}</reb></r_ele><trans><name_type>${type}</name_type></trans></entry>`;
const name = (text: string, reading: string, style: Name["style"] = "japanese"): Name => ({ text, reading, style });
const dictionary = [entry("陽翔", "あきと"), entry("陽翔", "はると"), entry("蓮", "れん", "&fem;"), entry("森", "もり", "&surname;"), entry("翼", "つばさ", "&given;"), entry("東", "ひがし", "&place;")].join("\n");

describe("unproven", () => {
  it("accepts a person name that one entry spells and reads that way", () => {
    expect(unproven([name("陽翔", "はると"), name("蓮", "れん"), name("森", "もり"), name("翼", "つばさ")], dictionary)).toEqual([]);
  });

  it.each([
    ["a wrong reading", name("陽翔", "ようしょう")],
    ["the reading of another entry", name("蓮", "はると")],
    ["a name the dictionary does not have", name("颯太", "そうた")],
    ["a place", name("東", "ひがし")],
  ])("reports %s", (_, bad) => {
    expect(unproven([bad], dictionary)).toEqual([bad]);
  });

  it("leaves katakana and fantasy names alone", () => {
    expect(unproven([name("トム", "トム", "katakana"), name("アルド", "アルド", "fantasy")], dictionary)).toEqual([]);
  });
});
