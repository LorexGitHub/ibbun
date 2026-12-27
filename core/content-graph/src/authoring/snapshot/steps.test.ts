import { describe, expect, it } from "vitest";
import { emptyGraph } from "../../graph.ts";
import { authoring, systemClock } from "../authoring.ts";
import { memoryStore, type Store } from "../store.ts";
import type { SentenceRecord, WordRecord } from "./types.ts";

const word = (...glosses: string[]): WordRecord => ({
  key: "1",
  forms: ["食べる"],
  readings: [{ text: "たべる", pitchAccent: null }],
  senses: glosses.map((gloss) => ({ partsOfSpeech: ["v1"], glosses: [gloss] })),
  priorityTags: [],
  usuallyKana: false,
});

const sentence = (key: string, sense: number): SentenceRecord => ({
  key,
  text: `食べる${key}`,
  translationEn: "a",
  tokens: [],
  links: [{ entry: "1", form: "食べる", reading: null, sense, start: 0, end: 3 }],
  author: "ann",
  licence: "cc0",
});

const recorded = () => {
  const graph = emptyGraph();
  const real = memoryStore(graph);
  const redrafts: number[] = [];
  const retiredWith: number[] = [];
  const store: Store = {
    ...real,
    atomically: (work) =>
      real.atomically(async () => {
        const before = graph.queueEntry.length;
        const result = await work(store);
        const queued = graph.queueEntry.length - before;
        redrafts.push(queued);
        if (queued) retiredWith.push(graph.wordSense.filter((s) => s.retired).length);
        return result;
      }),
  };
  return { graph, redrafts, retiredWith, a: authoring(store, systemClock) };
};

const redraftedBySteps = async (links: number, stepRows: number) => {
  const { graph, redrafts, retiredWith, a } = recorded();
  const run = (upstreamVersion: string) => ({ upstreamVersion, checksum: "c" });
  await a.applySnapshot("jmdict", run("1"), [word("to eat", "to live on")], { release: true });
  const sentences = [sentence("0", 1), ...Array.from({ length: links }, (_, i) => sentence(String(i + 1), 2))];
  await a.applySnapshot("tatoeba", run("1"), sentences, { release: true });
  redrafts.length = 0;
  retiredWith.length = 0;
  await a.applySnapshot("jmdict", run("2"), [word("to eat")], { release: true, stepRows });
  const kept = graph.sentenceUsesWord.filter((l) => graph.wordSense.some((s) => s.id === l.senseId && !s.retired));
  return { redrafts: redrafts.filter((n) => n > 0), retiredWith, kept: graph.queueEntry.filter((e) => kept.some((l) => l.id === e.recordId)), queued: graph.queueEntry.length };
};

describe("redrafting the links of a sense that left", () => {
  it("takes no more links in one transaction than a step holds, and leaves a kept sense's links alone", async () => {
    expect(await redraftedBySteps(5, 2)).toMatchObject({ redrafts: [2, 2, 1], kept: [], queued: 5 });
  });

  it("stays with the sense's own transaction when the links fit one step", async () => {
    const { redrafts, retiredWith } = await redraftedBySteps(2, 2);
    expect(redrafts).toEqual([2]);
    expect(retiredWith).toEqual([1]);
  });
});
