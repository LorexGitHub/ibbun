import { describe, expect, it } from "vitest";
import type { GrammarPoint, Word } from "@ibbun/content-graph";
import { grammarLookup, wordLookup } from "../server/reading-api.ts";

const word = (parts: Partial<Pick<Word, "forms" | "readings" | "senses" | "level">>): Word =>
  ({ level: null, forms: [], readings: [], senses: [], ...parts }) as unknown as Word;
const sense = (...glosses: string[]) => ({ glosses }) as Word["senses"][number];

describe("wordLookup", () => {
  it("names the Word by its first written form, with its first reading and its level", () => {
    const view = wordLookup(word({ level: "N5", forms: [{ id: "1", text: "食べる" }], readings: [{ id: "2", text: "たべる", pitchAccent: null }], senses: [sense("to eat")] }));
    expect(view).toEqual({ kind: "word", label: "食べる", reading: "たべる", meanings: ["to eat"], level: "N5" });
  });

  it("falls back to the reading when the Word has no written form", () => {
    const view = wordLookup(word({ readings: [{ id: "2", text: "ええ", pitchAccent: null }], senses: [sense("yes")] }));
    expect(view).toMatchObject({ label: "ええ", reading: "ええ" });
  });

  it("has an empty label, no reading and no level when there is nothing", () => {
    expect(wordLookup(word({}))).toEqual({ kind: "word", label: "", reading: null, meanings: [], level: null });
  });

  it("gathers glosses across senses and keeps the first four", () => {
    const view = wordLookup(word({ senses: [sense("a", "b", "c"), sense("d", "e")] }));
    expect(view.meanings).toEqual(["a", "b", "c", "d"]);
  });
});

describe("grammarLookup", () => {
  const point = { id: "00000000-0000-7000-8000-00000000000c", title: "〜ので", meaning: "because", formation: ["plain form + ので"] } as unknown as GrammarPoint;

  it("gives the pattern, meaning and formation, and whether the Learner has met it", () => {
    expect(grammarLookup(point, false)).toEqual({ kind: "grammar_point", id: point.id, pattern: "〜ので", meaning: "because", formation: ["plain form + ので"], met: false });
    expect(grammarLookup(point, true).met).toBe(true);
  });
});
