import { describe, expect, it } from "vitest";
import { createFakeContentGraph } from "@ibbun/content-graph/testing";
import { world } from "./world.ts";

describe("the slice's test world", () => {
  it("numbers its Word's form, reading and sense from the first position", () => {
    const { graph } = world();
    expect([graph.wordForm[0]!.position, graph.wordReading[0]!.position, graph.wordSense[0]!.position]).toEqual([0, 0, 0]);
  });

  it("labels its Word by the Kanji form 食べる", async () => {
    expect((await createFakeContentGraph(world().graph).search("食べる")).map((s) => s.label)).toContain("食べる");
  });
});
