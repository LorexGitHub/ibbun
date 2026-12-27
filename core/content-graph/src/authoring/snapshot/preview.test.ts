import { describe, expect, it } from "vitest";
import { emptyGraph } from "../../graph.ts";
import { memoryStore } from "../store.ts";
import { previewStore } from "./preview.ts";

const key = (upstreamKey: string, recordId: string) => ({ dataset: "jmdict", upstreamKey, recordId });

describe("a preview of an import", () => {
  it("answers from its own writes by every column asked for, and leaves the database alone", async () => {
    const graph = emptyGraph();
    const real = memoryStore(graph);
    await real.insert("sourceKey", [key("1", "a"), key("2", "b")]);
    const preview = previewStore(real);
    await preview.insert("sourceKey", [key("3", "c"), key("4", "d")]);

    expect(await preview.rows("sourceKey", { dataset: "jmdict", upstreamKey: "3" })).toEqual([key("3", "c")]);
    await preview.remove("sourceKey", { upstreamKey: "3" });
    await preview.update("sourceKey", { upstreamKey: "1" }, { recordId: "z" });
    expect(await preview.rows("sourceKey", { dataset: "jmdict" })).toEqual([key("2", "b"), key("4", "d"), key("1", "z")]);
    expect(graph.sourceKey).toEqual([key("1", "a"), key("2", "b")]);
  });

  it("answers a version bump as a first version, without recording one", async () => {
    const graph = emptyGraph();
    expect(await previewStore(memoryStore(graph)).forceBumpVersion("a")).toBe(1);
    expect(graph.recordVersion).toEqual([]);
  });
});
