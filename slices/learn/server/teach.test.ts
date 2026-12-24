import { describe, expect, it } from "vitest";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { StudyItemId } from "@ibbun/shared";
import { parsed } from "./parsed.ts";
import { createTeacher } from "./teach.ts";

const setup = () => {
  const { graph } = n5Fixture();
  const point = () => parsed(StudyItemId, graph.studyItem[0]!.id);
  const word = () => parsed(StudyItemId, graph.word[0]!.id);
  const teacher = () => createTeacher(createFakeContentGraph(graph));
  const teach = async (...ids: StudyItemId[]) => teacher().teach(ids, new Set(), "2026-12-24");
  return { graph, point, word, teacher, teach };
};

describe("teaching", () => {
  it("teaches a Grammar Point with an approved Example: its lesson and its quiz question", async () => {
    const t = setup();
    const id = t.point();
    const [taught, ...rest] = await t.teach(id);
    expect(rest).toEqual([]);
    expect(taught?.lesson.studyItemId).toBe(id);
    expect(taught?.prompt.studyItemId).toBe(id);
    expect(taught?.prompt.facets.map((f) => f.facet)).toEqual(["cloze"]);
    expect(await t.teacher().isTaught(id)).toBe(true);
  });

  it("lays the right card among others for each question", async () => {
    const t = setup();
    const ids = t.graph.studyItem.filter((i) => i.type === "grammar_point").map((i) => parsed(StudyItemId, i.id));
    const taught = await t.teach(...ids);
    expect(taught.length).toBeGreaterThan(2);
    for (const { prompt } of taught) {
      const laid = prompt.cards.map((card) => card.studyItemId);
      expect(laid).toContain(prompt.studyItemId);
      expect(laid.length).toBeGreaterThan(1);
      expect(laid.every((id) => ids.includes(id))).toBe(true);
    }
  });

  it("lays the batch's own cards and those already met before strangers", async () => {
    const t = setup();
    const graph = createFakeContentGraph(t.graph);
    const points = await graph.levelList("N5", "grammar_point");
    const strangers = Array.from({ length: 60 }, (_, i) => ({ ...points[0]!, id: parsed(StudyItemId, `00000000-0000-4000-9000-${String(i).padStart(12, "0")}`), label: `ぬ${i}`, meaning: "" }));
    const teacher = createTeacher({ ...graph, levelList: async () => [...points, ...strangers] });
    const ids = points.map((p) => p.id);
    const firstMat = async (batch: StudyItemId[], met: StudyItemId[]) => (await teacher.teach(batch, new Set(met), "2026-12-24"))[0]!.prompt.cards.map((c) => c.studyItemId);
    const own = (mat: StudyItemId[]) => mat.filter((id) => ids.includes(id)).length;
    const together = await firstMat(ids, []);
    expect(own(together)).toBeGreaterThan(own(await firstMat(ids.slice(0, 1), [])));
    expect(await firstMat(ids.slice(0, 1), ids)).toEqual(together);
  });

  it("teaches nothing else: a Word is not a Study Item to learn", async () => {
    const t = setup();
    expect(await t.teach(t.word())).toEqual([]);
    expect(await t.teacher().isTaught(t.word())).toBe(false);
  });

  it("teaches a Grammar Point only once it has an approved Example", async () => {
    const t = setup();
    const id = t.point();
    t.graph.example = t.graph.example.filter((e) => e.studyItemId !== id);
    expect(await t.teach(id)).toEqual([]);
  });

  it("knows no Study Item that does not exist", async () => {
    const missing = parsed(StudyItemId, "00000000-0000-4000-8000-000000000999");
    expect(await setup().teach(missing)).toEqual([]);
    expect(await setup().teacher().isTaught(missing)).toBe(false);
  });

  it("finds an Example only when it is the Grammar Point's own", async () => {
    const t = setup();
    const id = t.point();
    const [taught] = await t.teach(id);
    expect(await t.teacher().locate(id, taught!.prompt.exampleId)).not.toBeNull();
    expect(await t.teacher().locate(id, "nope")).toBeNull();
    expect(await t.teacher().locate(t.word(), taught!.prompt.exampleId)).toBeNull();
  });
});
