import { describe, expect, it } from "vitest";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { createFakeJobs } from "@ibbun/jobs";
import type { Nlp } from "@ibbun/nlp";
import type { GrammarSources } from "./download.ts";
import { downloadGrammarSources } from "./download.ts";
import { japaneseTitle, parseHanabira } from "./hanabira.ts";
import { grammarSeedJob, runGrammarSeed, type GrammarSeedDeps } from "./index.ts";
import { readTanosPoints } from "./tanos.ts";
import { withOffsets } from "./tokens.ts";

const entry = (title: string, formation = "Noun + が + いちばん", examples = [{ jp: "寿司が一番好きです。", romaji: "x", en: "I like sushi the most." }]) => ({
  title,
  short_explanation: "the most",
  long_explanation: "A long note.",
  formation,
  examples,
});

describe("parseHanabira", () => {
  it("keeps the Japanese pattern, splits formation into slots, and carries the long explanation as notes and the examples", () => {
    const [point] = parseHanabira("N5", JSON.stringify([entry("A が いちばん～ (A ga ichiban～)")]));
    expect(point).toEqual({
      key: "N5:0",
      level: "N5",
      title: "A が いちばん～",
      meaning: "the most",
      notes: "A long note.",
      formation: ["Noun", "が", "いちばん"],
      examples: [{ text: "寿司が一番好きです。", translationEn: "I like sushi the most." }],
    });
  });

  it("keys each point by its place in the level file", () => {
    expect(parseHanabira("N3", JSON.stringify([entry("a"), entry("b")])).map((p) => p.key)).toEqual(["N3:0", "N3:1"]);
  });

  it("drops a trailing bracket in either width and leaves other brackets alone", () => {
    expect(japaneseTitle("ないではおかない (~ nai de wa okanai)")).toBe("ないではおかない");
    expect(japaneseTitle("A。しかし、～B。（A. Shikashi）")).toBe("A。しかし、～B。");
    expect(japaneseTitle("（は）〜だ")).toBe("（は）〜だ");
    expect(japaneseTitle("い-Adjective: Negative Polite Form")).toBe("い-Adjective くないです");
  });

  it("skips empty formation slots", () => {
    expect(parseHanabira("N5", JSON.stringify([entry("a", "V-て +  + しまう ")]))[0]!.formation).toEqual(["V-て", "しまう"]);
  });

  it("rejects a file that is not a list of grammar entries", () => {
    expect(() => parseHanabira("N5", JSON.stringify([{ title: "x" }]))).toThrow();
  });

  it("fails the run naming a field hanabira added to a point", () => {
    expect(() => parseHanabira("N5", JSON.stringify([{ ...entry("a"), audio: "x.mp3" }]))).toThrow(/audio/);
  });

  it("fails the run naming a field hanabira added to an example", () => {
    const point = entry("a");
    expect(() => parseHanabira("N5", JSON.stringify([{ ...point, examples: [{ ...point.examples[0], audio: "x" }] }]))).toThrow(/audio/);
  });
});

describe("readTanosPoints", () => {
  const point = { key: "535", level: "N5", title: "です" };

  it("reads each point", () => {
    expect(readTanosPoints([point])).toEqual([point]);
  });

  it("refuses a repeated key, a blank title, an unknown level and an empty list", () => {
    expect(() => readTanosPoints([point, point])).toThrow("must not repeat a key");
    expect(() => readTanosPoints([{ ...point, title: " " }])).toThrow("title");
    expect(() => readTanosPoints([{ ...point, level: "N6" }])).toThrow("level");
    expect(() => readTanosPoints([])).toThrow("tanos-points.json");
  });
});

describe("withOffsets", () => {
  it("places each token right after the one before it", () => {
    const token = (surface: string, conjugation: { type: string; form: string } | null) => ({ surface, lemma: surface, reading: surface, partOfSpeech: ["助詞"], conjugation });
    expect(withOffsets([token("食べ", { type: "t", form: "連用形" }), token("て", null)])).toEqual([
      { surface: "食べ", lemma: "食べ", reading: "食べ", partOfSpeech: ["助詞"], conjugationForm: "連用形", start: 0, end: 2 },
      { surface: "て", lemma: "て", reading: "て", partOfSpeech: ["助詞"], conjugationForm: null, start: 2, end: 3 },
    ]);
  });
});

const nlp: Nlp = { tokenize: async (text) => [{ surface: text, lemma: text, reading: text, partOfSpeech: ["名詞"], conjugation: null }] };

const sources: GrammarSources = {
  hanabiraCommit: "abc123",
  tanosSnapshot: "2020",
  hanabira: parseHanabira("N5", JSON.stringify([entry("A が いちばん～ (A ga ichiban～)"), entry("ます", "V-ます")])),
  tanos: [{ key: "1", level: "N5", title: "～がいちばん" }],
};

const world = () => {
  const graph = emptyGraph();
  const authoring = createFakeAuthoring(graph);
  const jobs = createFakeJobs();
  const deps: GrammarSeedDeps = { nlp, jobs, authoring, transact: (work) => work(authoring), download: async () => sources };
  return { graph, authoring, jobs, deps };
};

describe("runGrammarSeed", () => {
  it("keeps at most 16 sentences at the tokenizer at once, however many points there are", async () => {
    const w = world();
    let inFlight = 0;
    let most = 0;
    w.deps.nlp = {
      tokenize: async (text) => {
        most = Math.max(most, ++inFlight);
        await new Promise((done) => setTimeout(done, 1));
        inFlight--;
        return nlp.tokenize(text);
      },
    };
    const points = Array.from({ length: 40 }, (_, i) => ({ ...sources.hanabira[0]!, key: `N5:${i}`, title: `点${i}`, examples: [{ text: `文${i}`, translationEn: "a" }, { text: `文${i}b`, translationEn: "b" }] }));
    w.deps.download = async () => ({ ...sources, hanabira: points });
    await runGrammarSeed(w.deps);
    expect(most).toBe(16);
    expect(w.graph.sentence.map((s) => s.text)).toEqual(points.flatMap((p) => p.examples.map((e) => e.text)));
  });

  it("seeds every point from both lists as a draft Grammar Point with its list level", async () => {
    const w = world();
    expect(await runGrammarSeed(w.deps)).toBe(true);
    expect(w.graph.grammarPoint.map((p) => p.title).sort()).toEqual(["A が いちばん～", "ます", "～がいちばん"]);
    expect(w.graph.studyItem.every((i) => i.type === "grammar_point" && i.approval === "draft" && !i.retired)).toBe(true);
    expect(w.graph.levelCandidate.map((l) => [l.level, l.kind]).every(([level, kind]) => level === "N5" && kind === "list")).toBe(true);
    expect(w.graph.levelCandidate).toHaveLength(3);
  });

  it("starts hanabira's points from its text: meaning, long explanation as notes, formation slots, a form with its register", async () => {
    const w = world();
    await runGrammarSeed(w.deps);
    const masu = w.graph.grammarPoint.find((p) => p.title === "ます")!;
    expect(masu).toMatchObject({ meaning: "the most", notes: "A long note.", formation: ["V-ます"], forms: [{ text: "ます", register: "polite" }], register: "neutral", matcherRule: null });
    const tanos = w.graph.grammarPoint.find((p) => p.title === "～がいちばん")!;
    expect(tanos).toMatchObject({ meaning: "", notes: null, formation: [], forms: [{ text: "～がいちばん", register: "casual" }] });
  });

  it("records the source keys the merge proposal kind reads, one dataset per list", async () => {
    const w = world();
    await runGrammarSeed(w.deps);
    expect(w.graph.sourceKey.map((k) => [k.dataset, k.upstreamKey]).sort()).toEqual([["hanabira", "N5:0"], ["hanabira", "N5:1"], ["tanos", "1"]]);
  });

  it("imports hanabira's examples as draft Sentences credited to hanabira, each with a draft demonstrates link over the whole Sentence", async () => {
    const w = world();
    await runGrammarSeed(w.deps);
    expect(w.graph.sentence).toHaveLength(2);
    const [sentence] = w.graph.sentence;
    expect(sentence).toMatchObject({ text: "寿司が一番好きです。", translationEn: "I like sushi the most.", approval: "draft", retired: false, unlevelledWordCount: 0 });
    expect(sentence!.tokens).toEqual([expect.objectContaining({ start: 0, end: sentence!.text.length })]);
    const [provenance] = w.graph.provenance.filter((p) => p.id === sentence!.provenanceId);
    expect(provenance).toMatchObject({ licence: "cc-by-4.0", sourceUrl: "https://hanabira.org" });
    expect(w.graph.sentenceDemonstratesGrammar).toHaveLength(2);
    expect(w.graph.sentenceDemonstratesGrammar[0]).toMatchObject({ sentenceId: sentence!.id, spanStart: 0, spanEnd: sentence!.text.length, approval: "draft", retired: false });
    const point = w.graph.sentenceDemonstratesGrammar[0]!.grammarPointId;
    expect(w.graph.sourceKey.find((k) => k.recordId === point)?.dataset).toBe("hanabira");
  });

  it("records one applied Import Run per list with the hanabira commit and the Tanos credit", async () => {
    const w = world();
    await runGrammarSeed(w.deps);
    expect(w.graph.importRun.map((r) => [r.dataset, r.upstreamVersion, r.status, r.counts]).sort()).toEqual([
      ["hanabira", "abc123", "applied", { added: 2, sentences: 2 }],
      ["tanos-grammar", "2020", "applied", { added: 1, sentences: 0 }],
    ]);
    const tanos = w.graph.provenance.find((p) => p.licence === "cc-by");
    expect(tanos?.sourceUrl).toBe("https://www.tanos.co.uk/jlpt/");
  });

  it("asks for a merge proposal for each hanabira point and for none of the Tanos points", async () => {
    const w = world();
    const queued: unknown[] = [];
    w.deps.jobs = { enqueue: async (contract, payload) => void (contract.name === ContentGenerate.name && queued.push(payload)) };
    await runGrammarSeed(w.deps);
    const requests = w.graph.generationRequest;
    expect(requests.map((r) => r.kind)).toEqual(["merge_proposal", "merge_proposal"]);
    const hanabira = new Set(w.graph.sourceKey.filter((k) => k.dataset === "hanabira").map((k) => k.recordId));
    expect(requests.every((r) => hanabira.has(r.targetId))).toBe(true);
    expect(queued).toEqual(requests.map((r) => ({ requestId: r.id })));
  });

  it("leaves no schedule and no override behind", async () => {
    const w = world();
    await runGrammarSeed(w.deps);
    expect(w.graph.override).toEqual([]);
    expect(grammarSeedJob((work) => work(w.deps)).schedule).toBeUndefined();
  });

  it("does nothing the second time", async () => {
    const w = world();
    await runGrammarSeed(w.deps);
    const sizes = () => [w.graph.studyItem.length, w.graph.sentence.length, w.graph.importRun.length, w.graph.generationRequest.length];
    const before = sizes();
    expect(await runGrammarSeed(w.deps)).toBe(false);
    expect(sizes()).toEqual(before);
  });

  it.each([1, 2, 3, 4, 5, 6])("finishes what a run that died at write %i began, seeding each point once", async (dies) => {
    const w = world();
    let writes = 0;
    w.deps.transact = async (work) => {
      if (++writes === dies) throw new Error("killed");
      return work(w.authoring);
    };
    await expect(runGrammarSeed(w.deps)).rejects.toThrow("killed");
    expect(w.graph.importRun.filter((r) => r.status === "applied")).toEqual([]);
    w.deps.transact = (work) => work(w.authoring);
    expect(await runGrammarSeed(w.deps)).toBe(true);
    expect(w.graph.grammarPoint.map((p) => p.title).sort()).toEqual(["A が いちばん～", "ます", "～がいちばん"]);
    expect(w.graph.sentence).toHaveLength(2);
    expect(w.graph.importRun.map((r) => r.status)).toEqual(["applied", "applied"]);
    expect(w.graph.generationRequest).toHaveLength(2);
    expect(w.graph.provenance).toHaveLength(2);
  });

  it("runs as the import.grammar-seed job", async () => {
    const w = world();
    const jobs = createFakeJobs();
    await jobs.work([grammarSeedJob((work) => work(w.deps))]);
    await jobs.enqueue(grammarSeedJob((work) => work(w.deps)).contract, {});
    await jobs.drain();
    expect(w.graph.grammarPoint).toHaveLength(3);
  });
});

describe("downloadGrammarSources", () => {
  const COMMIT = "1462bb37f0eb229fea58a18eb4855428bdbffa25";
  const level = (n: string) => JSON.stringify([entry(`点${n}`)]);
  const answer = (url: string): Response => {
    if (url.startsWith(`https://raw.githubusercontent.com/tristcoil/hanabira.org-japanese-content/${COMMIT}/grammar_json/`)) return new Response(level(url.match(/_(N\d)_/)![1]!));
    return new Response("nope", { status: 404 });
  };

  it("reads the five hanabira level files at the reviewed commit and the Tanos points without asking the Wayback Machine", async () => {
    const urls: string[] = [];
    const got = await downloadGrammarSources(async (input) => (urls.push(String(input)), answer(String(input))));
    expect(got.hanabiraCommit).toBe(COMMIT);
    expect(got.hanabira.map((p) => [p.level, p.title])).toEqual([["N5", "点N5"], ["N4", "点N4"], ["N3", "点N3"], ["N2", "点N2"], ["N1", "点N1"]]);
    expect(["N5", "N4", "N3", "N2", "N1"].map((l) => got.tanos.filter((e) => e.level === l).length)).toEqual([40, 50, 63, 63, 71]);
    expect(got.tanos[0]).toEqual({ key: "535", level: "N5", title: "です" });
    expect(urls).toHaveLength(5);
  });

  it("asks again when GitHub drops a request or answers 503", async () => {
    const asked = new Map<string, number>();
    const got = await downloadGrammarSources(async (input) => {
      const url = String(input);
      const nth = (asked.get(url) ?? 0) + 1;
      asked.set(url, nth);
      if (url.includes("_N5_") && nth === 1) throw new TypeError("fetch failed");
      if (url.includes("_N4_") && nth < 3) return new Response("busy", { status: 503 });
      return answer(url);
    });
    expect(got.hanabira.map((p) => p.level)).toEqual(["N5", "N4", "N3", "N2", "N1"]);
    expect([...asked.values()].sort()).toEqual([1, 1, 1, 2, 3]);
  });

  it("gives up after the third try, with the last failure", async () => {
    let tries = 0;
    const broken = (failure: () => Promise<Response>) => async (input: Parameters<typeof fetch>[0]) => (String(input).includes("_N5_") ? (tries++, failure()) : answer(String(input)));
    await expect(downloadGrammarSources(broken(async () => Promise.reject(new TypeError("fetch failed"))))).rejects.toThrow("fetch failed");
    expect(tries).toBe(3);
    tries = 0;
    await expect(downloadGrammarSources(broken(async () => new Response("busy", { status: 503 })))).rejects.toThrow("503");
    expect(tries).toBe(3);
  });

  it("does not ask again for a page that is not there", async () => {
    let tries = 0;
    await expect(downloadGrammarSources(async (input) => (String(input).includes("_N5_") ? (tries++, new Response("", { status: 404 })) : answer(String(input))))).rejects.toThrow("404");
    expect(tries).toBe(1);
  });
});
