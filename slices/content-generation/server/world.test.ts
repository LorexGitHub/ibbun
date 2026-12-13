import type { StudyItemId } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { createFakeContentGraph } from "@ibbun/content-graph/testing";
import { world } from "./world.testing.ts";

describe("the slice's test world", () => {
  it("numbers its Word's form, reading and sense from the first position", () => {
    const { graph } = world();
    expect([graph.wordForm[0]!.position, graph.wordReading[0]!.position, graph.wordSense[0]!.position]).toEqual([0, 0, 0]);
  });

  it("serves its Word as dictionary data, by the Kanji form 食べる", async () => {
    const w = world();
    expect((await createFakeContentGraph(w.graph).word(w.wordId as StudyItemId))?.forms.map((f) => f.text)).toEqual(["食べる"]);
  });
});
