import type { ContentGraph } from "@ibbun/content-graph";
import { createDealer } from "@ibbun/content-graph/mat";
import type { StudyItemId } from "@ibbun/shared";
import { lessonOf } from "./lesson.ts";
import { isTaught, promptOf } from "./prompt.ts";

const askingOf = async (graph: ContentGraph, id: StudyItemId) => {
  const page = await graph.studyItem(id);
  const example = page?.examples[0];
  return page && isTaught(page) && example ? { page, example } : null;
};

const teach = async (graph: ContentGraph, ids: StudyItemId[], met: ReadonlySet<StudyItemId>, day: string) => {
  const asking = (await Promise.all(ids.map((id) => askingOf(graph, id)))).filter((a) => a !== null);
  const mats = await createDealer(graph)(asking, new Set([...met, ...ids]), day);
  return asking.map(({ page, example }, i) => ({ lesson: lessonOf(page, page.examples), prompt: promptOf(page, example, mats[i]!) }));
};

const locate = async (graph: ContentGraph, studyItemId: StudyItemId, exampleId: string) => {
  const page = await graph.studyItem(studyItemId);
  const example = page?.examples.find((e) => e.id === exampleId);
  return page && isTaught(page) && example ? { page, example } : null;
};

export const createTeacher = (graph: ContentGraph) => ({
  teach: (ids: StudyItemId[], met: ReadonlySet<StudyItemId>, day: string) => teach(graph, ids, met, day),
  locate: (studyItemId: StudyItemId, exampleId: string) => locate(graph, studyItemId, exampleId),
  isTaught: async (studyItemId: StudyItemId) => {
    const page = await graph.studyItem(studyItemId);
    return page !== null && isTaught(page);
  },
});

export type Teacher = ReturnType<typeof createTeacher>;
