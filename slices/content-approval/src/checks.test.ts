import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { checkedSentence } from "./checks.ts";

const life = { approval: "approved" as const, retired: false, provenanceId: "p1" };

const world = () => {
  const graph = emptyGraph();
  const word = (form: string, level: "N5" | "N4" | null) => {
    const id = randomUUID();
    graph.word.push({ id, priorityTags: [], usuallyKana: false, ...life });
    graph.wordForm.push({ id: randomUUID(), wordId: id, position: 0, text: form, ...life });
    if (level) graph.levelCandidate.push({ id: randomUUID(), studyItemId: id, level, kind: "list", ...life });
    return id;
  };
  return { graph, a: createFakeAuthoring(graph), word };
};

const token = (lemma: string, start: number) => ({ surface: lemma, lemma, reading: lemma, partOfSpeech: ["名詞"], conjugationForm: null, start, end: start + lemma.length });

describe("linking tokens to Words", () => {
  it("links a spelling shared by several Words to the easiest levelled one, an unlevelled-only spelling to its Word, and an unknown one to nothing", async () => {
    const w = world();
    w.word("かう", null);
    w.word("かう", "N4");
    const easiest = w.word("かう", "N5");
    const lone = w.word("ぬえ", null);
    const sentence = { id: randomUUID(), text: "かうぬえぽ", translationEn: null, tokens: [], unlevelledWordCount: 0, ...life };
    const checked = await checkedSentence(w.a, sentence, [token("かう", 0), token("ぬえ", 2), token("ぽ", 4)]);
    expect(checked.tokens.map((t) => t.word)).toEqual([{ id: easiest, level: "N5" }, { id: lone, level: null }, null]);
  });

  it("links a noun after a prefix to the Word they make together, or to its own Word when there is none", async () => {
    const w = world();
    const tea = w.word("お茶", "N5");
    w.word("茶", "N4");
    const flower = w.word("花", "N5");
    const prefix = (surface: string, start: number) => ({ ...token(surface, start), partOfSpeech: ["接頭辞"] });
    const sentence = { id: randomUUID(), text: "お茶ご花", translationEn: null, tokens: [], unlevelledWordCount: 0, ...life };
    const checked = await checkedSentence(w.a, sentence, [prefix("お", 0), token("茶", 1), prefix("ご", 2), token("花", 3)]);
    expect(checked.tokens.map((t) => t.word?.id)).toEqual([undefined, tea, undefined, flower]);
  });

  it("ignores a draft or retired spelling", async () => {
    const w = world();
    w.word("かう", "N5");
    w.word("ぬえ", "N5");
    for (const form of w.graph.wordForm) Object.assign(form, form.text === "かう" ? { approval: "draft" } : { retired: true });
    const sentence = { id: randomUUID(), text: "かうぬえ", translationEn: null, tokens: [], unlevelledWordCount: 0, ...life };
    const checked = await checkedSentence(w.a, sentence, [token("かう", 0), token("ぬえ", 2)]);
    expect(checked.tokens.map((t) => t.word)).toEqual([null, null]);
  });
});
