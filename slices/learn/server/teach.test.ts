import { describe, expect, it } from "vitest";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { StudyItemId } from "@ibbun/shared";
import { parsed } from "./parsed.ts";
import { createTeacher } from "./teach.ts";

const setup = () => {
  const { graph } = n5Fixture();
  const point = () => parsed(StudyItemId, graph.studyItem[0]!.id);
  const word = () => parsed(StudyItemId, graph.word[0]!.id);
  return { graph, point, word, teacher: () => createTeacher(createFakeContentGraph(graph)) };
};

describe("teaching", () => {
  it("teaches a Grammar Point with an approved Example: its lesson and its quiz question", async () => {
    const t = setup();
    const id = t.point();
    const taught = await t.teacher().teach(id);
    expect(taught?.lesson.studyItemId).toBe(id);
    expect(taught?.prompt.studyItemId).toBe(id);
    expect(taught?.prompt.facets.map((f) => f.facet)).toEqual(["cloze"]);
    expect(await t.teacher().isTaught(id)).toBe(true);
  });

  it("teaches nothing else: a Word is not a Study Item to learn", async () => {
    const t = setup();
    expect(await t.teacher().teach(t.word())).toBeNull();
    expect(await t.teacher().isTaught(t.word())).toBe(false);
  });

  it("teaches a Grammar Point only once it has an approved Example", async () => {
    const t = setup();
    const id = t.point();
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
    const id = t.point();
    const taught = await t.teacher().teach(id);
    expect(await t.teacher().locate(id, taught!.prompt.exampleId)).not.toBeNull();
    expect(await t.teacher().locate(id, "nope")).toBeNull();
    expect(await t.teacher().locate(t.word(), taught!.prompt.exampleId)).toBeNull();
  });
});
