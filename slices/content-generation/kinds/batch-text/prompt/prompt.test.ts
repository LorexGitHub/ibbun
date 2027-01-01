import { describe, expect, it } from "vitest";
import { n5Fixture } from "@ibbun/content-graph/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { parseStrict } from "../../../parse.ts";
import { buildFixPrompt, buildPrompt } from "./build.ts";
import { MISTAKE_RULES } from "./mistakes.ts";
import { PARTS } from "./parts/index.ts";
import { drivesPlot, pickGenre, retell } from "./pick.ts";
import { PointPool, PointPools, POINTS, type Point } from "./points.ts";
import { seededRng } from "./rng.ts";
import { GENRES } from "./scenes.ts";
import { keepLines, storyLines } from "./story-lines.ts";

const id = (n: number) => parseStrict(StudyItemId, `00000058-0000-7000-8000-${String(n).padStart(12, "0")}`, "id");
const learner = (n: number) => parseStrict(LearnerId, `00000099-0000-7000-8000-${String(n).padStart(12, "0")}`, "id");

const shipped: Point[] = Object.values(POINTS).map((pool, i) => ({ id: id(i), ...pool }));

describe("Grammar Point pools", () => {
  it("cover every studyable N5 and N4 Grammar Point of the fixture", () => {
    const { graph } = n5Fixture();
    const levelled = new Set(graph.levelCandidate.filter((c) => c.level === "N5" || c.level === "N4").map((c) => c.studyItemId));
    const studyable = graph.studyItem.filter((s) => s.type === "grammar_point" && s.approval === "approved" && !s.retired && levelled.has(s.id));
    expect(studyable.length).toBeGreaterThan(0);
    expect(studyable.filter((s) => !(s.id in POINTS)).map((s) => s.id)).toEqual([]);
  });

  it("cover the studyable N5 Grammar Points of the published hanabira list", () => {
    expect(Object.keys(POINTS).filter((key) => key.startsWith("hanabira:N5:"))).toHaveLength(118);
  });

  it("cover the studyable N4 Grammar Points of the published hanabira list", () => {
    expect(Object.keys(POINTS).filter((key) => key.startsWith("hanabira:N4:"))).toHaveLength(108);
  });

  it("cover the studyable N3 Grammar Points of the published hanabira list", () => {
    expect(Object.keys(POINTS).filter((key) => key.startsWith("hanabira:N3:"))).toHaveLength(103);
  });

  it("cover the studyable N2 Grammar Points of the published hanabira list", () => {
    expect(Object.keys(POINTS).filter((key) => key.startsWith("hanabira:N2:"))).toHaveLength(164);
  });

  it("cover the studyable N1 Grammar Points of the published hanabira list", () => {
    expect(Object.keys(POINTS).filter((key) => key.startsWith("hanabira:N1:"))).toHaveLength(193);
  });

  it("use no example sentence for two points", () => {
    const examples = Object.values(POINTS).flatMap((pool) => [...new Set(pool.examples)]);
    expect(examples.filter((example, i) => examples.indexOf(example) !== i)).toEqual([]);
  });

  it("hold 3 to 5 examples each", () => {
    for (const pool of Object.values(POINTS)) expect(pool.examples.length).toBeGreaterThanOrEqual(3);
    expect(PointPool.safeParse({ ...Object.values(POINTS)[0], examples: ["a", "b"] }).success).toBe(false);
    expect(PointPool.safeParse({ ...Object.values(POINTS)[0], examples: ["a", "b", "c", "d", "e", "f"] }).success).toBe(false);
  });

  it("are refused when an entry has an unknown key or a blank field", () => {
    const entry = Object.values(POINTS)[0]!;
    expect(PointPool.safeParse({ ...entry, extra: 1 }).success).toBe(false);
    expect(PointPool.safeParse({ ...entry, form: "  " }).success).toBe(false);
  });

  it("are keyed by a Grammar Point id or by the source key it was imported under", () => {
    const entry = Object.values(POINTS)[0]!;
    for (const key of [id(1), "hanabira:N5:0", "hanabira:N1:244", "tanos:123"]) expect(PointPools.safeParse({ [key]: entry }).success, key).toBe(true);
    for (const key of ["not-an-id", "N5:0", "hanabira:N6:0", "hanabira:N5:", "hanabira:N5:0 ", "xhanabira:N5:0", "tanos:N5:0", "jmdict:123"]) expect(PointPools.safeParse({ [key]: entry }).success, key).toBe(false);
  });
});

const everyday = PARTS.worlds.find((w) => w.id === "everyday")!;
const library = everyday.places.find((p) => p.id === "library")!;
const choice = PARTS.shapes.find((s) => s.id === "choice")!;
const story = { worldId: "everyday", worldDescription: everyday.description, placeId: "library", shapeId: "choice", mood: "calm", themeWords: [], names: [] };

describe("retell", () => {
  it("finds the World, Place and Plot Shape a stored story was built from", () => {
    expect(retell(story, PARTS)).toEqual({ story, world: everyday, place: library, shape: choice });
  });

  it.each([{ worldId: "gone" }, { placeId: "gone" }, { shapeId: "gone" }])("finds nothing when a part no longer exists: %o", (gone) => {
    expect(retell({ ...story, ...gone }, PARTS)).toBeUndefined();
  });
});

describe("drivesPlot", () => {
  const fiction = { ...story, worldId: "cosy" };
  const passages = Array.from({ length: 1000 }, (_, n) => `passage-${n}`);

  it("lets the World drive about half of the fiction texts", () => {
    const driven = passages.filter((passage) => drivesPlot(fiction, passage)).length;
    expect(driven).toBeGreaterThan(450);
    expect(driven).toBeLessThan(550);
  });

  it("decides the same again for the same text", () => {
    for (const passage of passages.slice(0, 20)) expect(drivesPlot(fiction, passage)).toBe(drivesPlot(fiction, passage));
  });

  it("never lets everyday life drive a plot", () => {
    expect(passages.filter((passage) => drivesPlot(story, passage))).toEqual([]);
  });
});

describe("pickGenre", () => {
  const all = GENRES.map((g) => g.id);
  const rotate = (n: number, turns: number, allowed: (turn: number) => readonly string[] = () => all) => {
    const used: string[] = [];
    for (let turn = 0; turn < turns; turn++) used.push(pickGenre(learner(n), used, allowed(turn)).id);
    return used;
  };

  it("uses every Genre once per cycle, in the same order each time", () => {
    const [first, second] = [rotate(1, all.length), rotate(1, all.length * 2).slice(all.length)];
    expect(new Set(first).size).toBe(all.length);
    expect(second).toEqual(first);
  });

  it("rotates in a different order for different Learners", () => {
    expect(new Set(Array.from({ length: 6 }, (_, n) => rotate(n, all.length).join())).size).toBeGreaterThan(1);
  });

  it("skips a Genre the World does not list, and repeats none in a row", () => {
    const some = ["story", "diary", "dialogue"];
    const used = rotate(1, 24, (turn) => (turn % 2 ? some : all));
    for (const [turn, genre] of used.entries()) {
      if (turn % 2) expect(some).toContain(genre);
      expect(genre).not.toBe(used[turn - 1]);
    }
  });
});

describe("buildPrompt", () => {
  const points = shipped.slice(0, 4);
  const input = (seed: string) => ({
    points,
    earlier: ["〜か (question marker)"],
    genre: GENRES[0]!,
    parts: { story, place: library, shape: choice, worldDrives: false },
    level: "N5" as const,
    length: { target: 180, min: 100, max: 270 },
    rng: seededRng(seed),
  });

  it("is the same for a fixed seed", () => {
    expect(buildPrompt(input("seed"))).toEqual(buildPrompt(input("seed")));
    expect(buildPrompt(input("seed"))).toMatchSnapshot();
  });

  it("picks the example of each point with the rng", () => {
    const seen = new Set(Array.from({ length: 30 }, (_, i) => buildPrompt(input(`s${i}`)).prompt));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("gives each point one example from its pool, with its form and situation", () => {
    const { prompt } = buildPrompt(input("seed"));
    for (const point of points) {
      expect(prompt).toContain(point.form);
      expect(prompt).toContain(point.situation);
      expect(point.examples.filter((example) => prompt.includes(example))).toHaveLength(1);
    }
  });

  it("states the genre, place, length, level and the JSON answer shape", () => {
    const { system, prompt } = buildPrompt(input("seed"));
    expect(prompt).toContain(GENRES[0]!.instruction);
    expect(prompt).toContain(`Place: ${library.description}.`);
    expect(prompt).toContain("about 180 characters long and never under 100 or over 270");
    expect(prompt).toContain("JLPT N5");
    expect(system).toContain('{"title"');
    expect(system).toContain("graded readers");
    expect(system).toContain("copy what they read");
    expect(system).toContain("with kanji");
  });

  it("tells the picked story and no fixed plot", () => {
    const { prompt } = buildPrompt(input("seed"));
    for (const line of storyLines({ story, place: library, shape: choice, level: "N5", worldDrives: false })) expect(prompt).toContain(line);
    expect(prompt).not.toMatch(/wants something|afternoon or evening|Japanese names/);
  });

  it("asks for no fixed number of characters or time of day in any Genre", () => {
    for (const { instruction } of GENRES) expect(instruction).not.toMatch(/two|afternoon|evening|day\b/);
  });

  it.each(["N5", "N3", "N1", "unlevelled"] as const)("asks for the vocabulary of %s, and allows a few harder words", (level) => {
    const { prompt } = buildPrompt({ ...input("seed"), level });
    expect(prompt).toContain(level === "unlevelled" ? "vocabulary of an advanced learner" : `vocabulary a learner at JLPT ${level} is expected to know`);
    expect(prompt).toContain("not only the easiest words");
    expect(prompt).toContain("A few words may be");
  });

  it.each([["N5", false], ["N4", false], ["N3", true], ["N2", true], ["N1", true], ["unlevelled", true]] as const)("asks %s for the usual kanji throughout: %s", (level, asked) => {
    expect(buildPrompt({ ...input("seed"), level }).prompt.includes("verbs, adjectives and adverbs too")).toBe(asked);
  });

  it("leaves out the earlier-items block when there are none", () => {
    expect(buildPrompt({ ...input("seed"), earlier: [] }).prompt).not.toContain("met before");
  });

  it("asks for no planning step and no proofreading", () => {
    const { system, prompt } = buildPrompt(input("seed"));
    expect(`${system}\n${prompt}`).not.toMatch(/plan first|proofread|double-check|think step/i);
  });

  it("names kinds of mistakes and quotes no example sentence from any pool", () => {
    const { prompt } = buildPrompt(input("seed"));
    for (const rule of MISTAKE_RULES) expect(prompt).toContain(rule);
    const mistakes = MISTAKE_RULES.join("\n");
    for (const pool of Object.values(POINTS)) for (const example of pool.examples) expect(mistakes).not.toContain(example.replace(/。$/, ""));
  });
});

describe("buildFixPrompt", () => {
  const input = { points: shipped.slice(0, 4), level: "N5" as const, length: { target: 180, min: 100, max: 270 } };
  const draft = { title: "雨の日", text: "ゆきさんとけんさんは図書館に行きました。" };

  it("gives check failures as feedback", () => {
    const { prompt, system } = buildFixPrompt(draft, { kind: "checks", failures: ["〜か is missing"] }, input);
    expect(prompt).toContain("automatic checks failed");
    expect(prompt).toContain("- 〜か is missing");
    expect(prompt).toContain(JSON.stringify(draft));
    expect(system).toContain('{"title"');
  });

  it("gives reviewer problems as feedback", () => {
    const { prompt } = buildFixPrompt(draft, { kind: "review", problems: ["行きました is conjugated wrongly"] }, input);
    expect(prompt).toContain("reviewer found");
    expect(prompt).toContain("- 行きました is conjugated wrongly");
  });

  it("repeats every Grammar Point, the length and the level, so a rewrite loses none of them", () => {
    const { prompt } = buildFixPrompt(draft, { kind: "review", problems: ["x"] }, input);
    expect(prompt).toContain("Keep the story and its characters");
    for (const point of input.points) expect(prompt).toContain(`- ${point.form}`);
    expect(prompt).toContain("between 100 and 270 characters");
    expect(prompt).toContain("JLPT N5 or easier");
    expect(prompt).toContain("JSON only");
  });

  it("keeps the World, Place and theme words of the story, and says nothing of them for a text without one", () => {
    const loop = { ...story, worldDescription: "a world of loops", themeWords: [{ text: "繰り返し", reading: "くりかえし", meaning: "repetition" }] };
    const feedback = { kind: "review" as const, problems: ["x"] };
    const { prompt } = buildFixPrompt(draft, feedback, { ...input, story: loop });
    for (const line of keepLines(loop)) expect(prompt).toContain(line);
    expect(buildFixPrompt(draft, feedback, input).prompt).not.toMatch(/World|undefined/);
  });
});
