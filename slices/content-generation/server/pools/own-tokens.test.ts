import { describe, expect, it } from "vitest";
import { wordsBeside } from "./own-tokens.ts";

const token = (surface: string, lemma: string, start: number) => ({ surface, lemma, reading: surface, partOfSpeech: ["名詞"], conjugationForm: null, start, end: start + surface.length });
const spring = [token("春", "春", 0), token("ごろ", "頃", 1), token("です", "です", 3)];
const surfaces = (tokens: readonly { surface: string }[]) => tokens.map((t) => t.surface);

describe("wordsBeside", () => {
  it("leaves out the words the rule matched, whatever their lemma", () => {
    expect(surfaces(wordsBeside({ pattern: [{ partOfSpeech: ["名詞"], endsWith: "ごろ" }] }, spring))).toEqual(["春", "です"]);
  });

  it("leaves out the helper ない of a negative form, which has no level of its own", () => {
    const not = { ...token("ない", "ない", 1), partOfSpeech: ["形容詞", "非自立可能"] };
    expect(surfaces(wordsBeside({ pattern: [{ lemma: "高い" }] }, [token("高く", "高い", 0), not]))).toEqual([]);
  });

  it("keeps a content ない, and another helper", () => {
    const content = { ...token("ない", "ない", 0), partOfSpeech: ["形容詞", "一般"] };
    const helper = { ...token("いる", "いる", 2), partOfSpeech: ["動詞", "非自立可能"] };
    expect(surfaces(wordsBeside({ pattern: [{ lemma: "だけ" }] }, [content, helper]))).toEqual(["ない", "いる"]);
  });

  it("keeps the words in a gap, which are not the Grammar Point", () => {
    const rule = { pattern: [{ lemma: "春" }, { gap: 2 }, { lemma: "です" }] as [{ lemma: string }, { gap: number }, { lemma: string }] };
    expect(surfaces(wordsBeside(rule, spring))).toEqual(["ごろ"]);
  });

  it("reads the lemmas and gaps of the rule's alternatives too", () => {
    expect(surfaces(wordsBeside({ pattern: [{ lemma: "夏" }], or: [[{ lemma: "春" }, { gap: 2 }, { lemma: "です" }]] }, spring))).toEqual(["ごろ"]);
  });
});
