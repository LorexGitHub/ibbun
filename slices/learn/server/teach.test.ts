import { describe, expect, it } from "vitest";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { StudyItemId } from "@ibbun/shared";
import { parsed } from "./parsed.ts";
import { createTeacher } from "./teach.ts";

const setup = () => {
  const { graph } = n5Fixture();
  const ofType = (type: string) => parsed(StudyItemId, graph.studyItem.find((i) => i.type === type)!.id);
  return { graph, ofType, teacher: () => createTeacher(createFakeContentGraph(graph)) };
};

describe("teaching", () => {
  it("teaches a Grammar Point with an approved Example: its lesson and its quiz question", async () => {
    const t = setup();
    const id = t.ofType("grammar_point");
    const taught = await t.teacher().teach(id);
    expect(taught?.lesson.studyItemId).toBe(id);
    expect(taught?.prompt.studyItemId).toBe(id);
    expect(taught?.prompt.facets.map((f) => f.facet)).toEqual(["cloze"]);
    expect(await t.teacher().isTaught(id)).toBe(true);
  });

  it("teaches nothing else: a Word and a Kanji are not Study Items to learn", async () => {
    const t = setup();
    for (const type of ["word", "kanji"]) {
      const id = t.ofType(type);
      expect(await t.teacher().teach(id), type).toBeNull();
      expect(await t.teacher().isTaught(id), type).toBe(false);
    }
  });

  it("teaches a Grammar Point only once it has an approved Example", async () => {
    const t = setup();
    const id = t.ofType("grammar_point");
    t.graph.example = t.graph.example.filter((e) => e.studyItemId !== id);
    expect(await t.teacher().teach(id)).toBeNull();
  });

  it("knows no Study Item that does not exist", async () => {
    const missing = parsed(StudyItemId, "00000000-0000-4000-8000-000000000999");
    expect(await setup().teacher().teach(missing)).toBeNull();
    expect(await setup().teacher().isTaught(missing)).toBe(false);
  });

  it("finds an Example only when it is the Grammar Point's own", async () => {
    const t = setup();
    const id = t.ofType("grammar_point");
    const taught = await t.teacher().teach(id);
    expect(await t.teacher().locate(id, taught!.prompt.exampleId)).not.toBeNull();
    expect(await t.teacher().locate(id, "nope")).toBeNull();
    expect(await t.teacher().locate(t.ofType("word"), taught!.prompt.exampleId)).toBeNull();
  });
});
