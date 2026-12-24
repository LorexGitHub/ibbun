import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { StudyItemId } from "@ibbun/shared";
import { parseStrict } from "../../parse.ts";
import { InvalidReason } from "../passage/reason.ts";
import { pointsOf } from "./points-of.ts";
import { PointPools } from "./prompt/index.ts";

const pool = (form: string) => ({ form, situation: "someone sets a limit", situationTags: ["rules"], examples: ["一", "二", "三"] });

const setup = (pools: Record<string, unknown>) => {
  const graph = emptyGraph();
  const auth = createFakeAuthoring(graph);
  const imported = (dataset: string, upstreamKey: string) => {
    const id = parseStrict(StudyItemId, randomUUID(), "id");
    graph.sourceKey.push({ dataset, upstreamKey, recordId: id });
    return id;
  };
  return { imported, read: (ids: StudyItemId[]) => pointsOf(auth, ids, parseStrict(PointPools, pools, "pools")) };
};

describe("the prompt pools of a batch", () => {
  it("are found by source key, whatever id the import gave the Grammar Point", async () => {
    const pools = { "hanabira:N5:28": pool("N + だけ"), "tanos:28": pool("N + しか") };
    for (const t of [setup(pools), setup(pools)]) {
      const only = t.imported("hanabira", "N5:28");
      const nothingBut = t.imported("tanos", "28");
      expect(await t.read([nothingBut, only])).toMatchObject([{ id: nothingBut, form: "N + しか" }, { id: only, form: "N + だけ" }]);
    }
  });

  it("are found by any of a Grammar Point's source keys", async () => {
    const graph = emptyGraph();
    const id = parseStrict(StudyItemId, randomUUID(), "id");
    graph.sourceKey.push({ dataset: "hanabira", upstreamKey: "N5:1", recordId: id }, { dataset: "tanos", upstreamKey: "7", recordId: id });
    const pools = parseStrict(PointPools, { "tanos:7": pool("N + だけ") }, "pools");
    expect(await pointsOf(createFakeAuthoring(graph), [id], pools)).toMatchObject([{ id, form: "N + だけ" }]);
  });

  it("are an invalid reason when a Grammar Point has none", async () => {
    const t = setup({ "hanabira:N5:28": pool("N + だけ") });
    const id = t.imported("hanabira", "N5:2");
    await expect(t.read([id])).rejects.toThrow(InvalidReason);
    await expect(t.read([id])).rejects.toThrow(`no prompt pool for Grammar Point ${id} (hanabira:N5:2)`);
  });
});
