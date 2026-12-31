import { describe, expect, it } from "vitest";
import { n5Fixture } from "@ibbun/content-graph/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { parseStrict } from "../../../parse.ts";
import { buildFixPrompt, buildPrompt } from "./build.ts";
import { MISTAKE_RULES } from "./mistakes.ts";
import { pickGenre, pickSetting, SETTING_MEMORY } from "./pick.ts";
import { PointPool, PointPools, POINTS, type Point } from "./points.ts";
import { seededRng } from "./rng.ts";
import { GENRES, SETTINGS, type Setting } from "./scenes.ts";

const id = (n: number) => parseStrict(StudyItemId, `00000058-0000-7000-8000-${String(n).padStart(12, "0")}`, "id");
const learner = (n: number) => parseStrict(LearnerId, `00000099-0000-7000-8000-${String(n).padStart(12, "0")}`, "id");
const needing = (n: number, ...situationTags: Point["situationTags"]) => ({ id: id(n), situationTags });
const setting = (name: string, ...tags: Setting["tags"]): Setting => ({ id: name, description: name, tags });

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

describe("pickSetting", () => {
  const tea = setting("tea", "rules", "plans");
  const park = setting("park", "plans", "permission");
  const all = setting("all", "rules", "plans", "permission");

  it("picks only a Setting whose tags cover every point", () => {
    const points = [needing(1, "rules"), needing(2, "permission", "plans")];
    for (let seed = 0; seed < 20; seed++) {
      const picked = pickSetting(points, seededRng(`s${seed}`), [], [tea, park, all]);
      expect(picked.setting.id).toBe("all");
      expect(picked.uncovered).toEqual([]);
    }
  });

  it("takes the Setting covering the most points and reports the uncovered ones", () => {
    const points = [needing(1, "rules"), needing(2, "plans"), needing(3, "wishes")];
    const picked = pickSetting(points, seededRng("a"), [], [tea, park]);
    expect(picked.setting.id).toBe("tea");
    expect(picked.uncovered).toEqual([id(3)]);
  });

  it("counts a point covered only when all of its tags are in the Setting", () => {
    const picked = pickSetting([needing(1, "rules", "permission")], seededRng("a"), [], [tea, park]);
    expect(picked.uncovered).toEqual([id(1)]);
  });

  it("skips a Setting used in the last texts when another fits as well", () => {
    const twin = setting("twin", "rules", "plans", "permission");
    for (let seed = 0; seed < 20; seed++) {
      expect(pickSetting([needing(1, "rules")], seededRng(`s${seed}`), ["all"], [all, twin]).setting.id).toBe("twin");
    }
  });

  it("forgets a Setting older than the last texts", () => {
    const twin = setting("twin", "rules", "plans", "permission");
    const old = ["all", ...Array.from({ length: SETTING_MEMORY }, (_, i) => `other-${i}`)];
    const seen = new Set(Array.from({ length: 40 }, (_, seed) => pickSetting([needing(1, "rules")], seededRng(`s${seed}`), old, [all, twin]).setting.id));
    expect(seen.has("all")).toBe(true);
  });

  it("reuses a recent Setting when it is the only one that covers the points", () => {
    expect(pickSetting([needing(1, "rules", "permission")], seededRng("a"), ["all"], [tea, all]).setting.id).toBe("all");
  });

  it("has a shipped Setting for every Grammar Point, and for every batch of 5 of the fixture's", () => {
    const points = shipped.filter((_, i) => i < 10);
    for (let start = 0; start + 5 <= points.length; start++) {
      expect(pickSetting(points.slice(start, start + 5), seededRng("a")).uncovered).toEqual([]);
    }
    for (const point of shipped) expect(pickSetting([point], seededRng("a")).uncovered).toEqual([]);
    expect(SETTINGS.length).toBeGreaterThan(SETTING_MEMORY);
  });
});

describe("pickGenre", () => {
  it("is the same for a Learner and a text index", () => {
    expect(pickGenre(learner(1), 4)).toEqual(pickGenre(learner(1), 4));
  });

  it("uses every Genre once per cycle", () => {
    const cycle = Array.from({ length: GENRES.length }, (_, i) => pickGenre(learner(1), i).id);
    expect(new Set(cycle).size).toBe(GENRES.length);
    expect(pickGenre(learner(1), GENRES.length).id).toBe(cycle[0]);
  });

  it("rotates in a different order for different Learners", () => {
    const order = (n: number) => GENRES.map((_, i) => pickGenre(learner(n), i).id).join();
    expect(new Set(Array.from({ length: 6 }, (_, n) => order(n))).size).toBeGreaterThan(1);
  });
});

describe("buildPrompt", () => {
  const points = shipped.slice(0, 4);
  const input = (seed: string) => ({
    points,
    earlier: ["〜か (question marker)"],
    genre: GENRES[0]!,
    setting: SETTINGS[0]!,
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

  it("states the genre, setting, length, level and the JSON answer shape", () => {
    const { system, prompt } = buildPrompt(input("seed"));
    expect(prompt).toContain(GENRES[0]!.instruction);
    expect(prompt).toContain(SETTINGS[0]!.description);
    expect(prompt).toContain("about 180 characters long and never under 100 or over 270");
    expect(prompt).toContain("JLPT N5");
    expect(system).toContain('{"title"');
    expect(system).toContain("graded readers");
    expect(system).toContain("copy what they read");
    expect(system).toContain("with kanji");
  });

  it("asks for two named characters, time order and want, problem, solution", () => {
    const { prompt } = buildPrompt(input("seed"));
    expect(prompt).toContain("Two named characters");
    expect(prompt).toContain("time order");
    expect(prompt).toContain("wants something");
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
    expect(prompt).toContain("Keep the story and both characters");
    for (const point of input.points) expect(prompt).toContain(`- ${point.form}`);
    expect(prompt).toContain("between 100 and 270 characters");
    expect(prompt).toContain("JLPT N5 or easier");
    expect(prompt).toContain("JSON only");
  });
});
