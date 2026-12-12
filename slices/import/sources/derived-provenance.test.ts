import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { derivedProvenance } from "./derived-provenance.ts";

const MATCHER = { name: "matcher", version: "2" };

const withProvenance = (...sources: { kind: string; process?: string; version?: string; by?: string }[]) => {
  const graph = emptyGraph();
  sources.forEach((source, n) => graph.provenance.push({ id: `p${n}`, source: source as never, licence: "ibbun", author: null, sourceUrl: null, inputs: [] }));
  return { graph, authoring: createFakeAuthoring(graph) };
};

describe("derivedProvenance", () => {
  it("reuses the provenance of the same process at the same version", async () => {
    const { graph, authoring } = withProvenance({ kind: "derived", process: "matcher", version: "2" });
    expect(await derivedProvenance(authoring, MATCHER)).toBe("p0");
    expect(graph.provenance).toHaveLength(1);
  });

  it.each([
    ["another version of the process", { kind: "derived", process: "matcher", version: "1" }],
    ["another process at the same version", { kind: "derived", process: "furigana", version: "2" }],
    ["a provenance that is not derived", { kind: "authored", by: "matcher" }],
  ])("adds a new one beside %s", async (_, source) => {
    const { graph, authoring } = withProvenance(source);
    const id = await derivedProvenance(authoring, MATCHER);
    expect(id).not.toBe("p0");
    expect(graph.provenance.find((p) => p.id === id)!.source).toEqual({ kind: "derived", process: "matcher", version: "2" });
  });
});
