import { describe, expect, it } from "vitest";
import { showsFurigana } from "./furigana.ts";

describe("showsFurigana", () => {
  it("On shows it on every Word, Off on none", () => {
    for (const wordLevel of ["N5", "N1", null] as const) {
      expect(showsFurigana("on", { wordLevel, textLevel: "N3" })).toBe(true);
      expect(showsFurigana("off", { wordLevel, textLevel: "N3" })).toBe(false);
    }
  });

  it("Mixed shows it on a Word at the text's own level or Unlevelled", () => {
    expect(showsFurigana("mixed", { wordLevel: "N3", textLevel: "N3" })).toBe(true);
    expect(showsFurigana("mixed", { wordLevel: null, textLevel: "N3" })).toBe(true);
    expect(showsFurigana("mixed", { wordLevel: "N2", textLevel: "N3" })).toBe(true);
  });

  it("Mixed leaves Words from lower levels bare", () => {
    expect(showsFurigana("mixed", { wordLevel: "N5", textLevel: "N3" })).toBe(false);
    expect(showsFurigana("mixed", { wordLevel: "N4", textLevel: "N3" })).toBe(false);
  });

  it("Mixed in an Unlevelled text shows only Unlevelled Words", () => {
    expect(showsFurigana("mixed", { wordLevel: null, textLevel: null })).toBe(true);
    expect(showsFurigana("mixed", { wordLevel: "N5", textLevel: null })).toBe(false);
  });
});
