import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { currentLevel } from "@ibbun/content-graph/levels";
import { applyEditorialLevels } from "./index.ts";
import { EDITORIAL_LEVELS } from "./levels.ts";

const world = () => {
  const graph = emptyGraph();
  const a = createFakeAuthoring(graph);
  const imported = randomUUID();
  graph.provenance.push({ id: imported, source: { kind: "authored", by: "test" }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const word = randomUUID();
  graph.word.push({ id: word, priorityTags: [], usuallyKana: false, approval: "approved", retired: false, provenanceId: imported });
  graph.sourceKey.push({ dataset: "jmdict", upstreamKey: "1586820", recordId: word });
  graph.levelCandidate.push({ id: randomUUID(), studyItemId: word, level: "N3", kind: "list", approval: "approved", retired: false, provenanceId: imported });
  return { graph, a, word };
};

const THANKS = [{ jmdict: "1586820", word: "ありがとう", level: "N5", why: "test" }] as const;

describe("applyEditorialLevels", () => {
  it("gives the Word an approved Editorial level, which outranks the List one", async () => {
    const w = world();
    expect(await applyEditorialLevels(w.a, THANKS)).toEqual({ added: 1, missing: [] });
    expect(currentLevel(await w.a.rows("levelCandidate", { studyItemId: w.word }))).toBe("N5");
    const [provenance] = w.graph.provenance.filter((p) => p.source.kind === "authored" && p.source.by.startsWith("supervisor"));
    expect(w.graph.levelCandidate.find((c) => c.kind === "editorial")!.provenanceId).toBe(provenance!.id);
  });

  it("adds nothing the second time, and reports a Word that is not in the graph", async () => {
    const w = world();
    await applyEditorialLevels(w.a, THANKS);
    expect(await applyEditorialLevels(w.a, [...THANKS, { jmdict: "9999999", word: "ない", level: "N5", why: "test" }])).toEqual({ added: 0, missing: ["ない (JMdict 9999999)"] });
    expect(w.graph.levelCandidate.filter((c) => c.kind === "editorial")).toHaveLength(1);
    expect(w.graph.provenance.filter((p) => p.source.kind === "authored" && p.source.by.startsWith("supervisor"))).toHaveLength(1);
  });

  it("lists each entry once, with a reason", () => {
    expect(new Set(EDITORIAL_LEVELS.map((e) => e.jmdict)).size).toBe(EDITORIAL_LEVELS.length);
    for (const e of EDITORIAL_LEVELS) expect(e.why.length).toBeGreaterThan(0);
  });

  it("only corrects Words to N5, N4 or N3: everyday words", () => {
    for (const e of EDITORIAL_LEVELS) expect(["N5", "N4", "N3"], e.word).toContain(e.level);
  });

  it.each([
    ["おはよう", "1612820", "N5"],
    ["ない", "1529520", "N5"],
    ["いけない", "1000730", "N5"],
    ["ただいま", "1538960", "N5"],
    ["かもしれない", "1420490", "N4"],
    ["お店", "2842661", "N5"],
    ["何時 (なんじ)", "1188770", "N5"],
    ["駅員", "1175150", "N4"],
    ["商店街", "1347190", "N3"],
  ])("levels %s (JMdict %s) at %s", (_word, jmdict, level) => {
    expect(EDITORIAL_LEVELS.find((e) => e.jmdict === jmdict)?.level).toBe(level);
  });
});
