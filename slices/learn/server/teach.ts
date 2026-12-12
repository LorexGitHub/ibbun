import type { ContentGraph } from "@ibbun/content-graph";
import type { StudyItemId } from "@ibbun/shared";
import { lessonOf } from "./lesson.ts";
import { isTaught, promptOf } from "./prompt.ts";

const teach = async (graph: ContentGraph, id: StudyItemId) => {
  const page = await graph.studyItem(id);
  const example = page?.examples[0];
  if (!page || !isTaught(page) || !example) return null;
  return { lesson: lessonOf(page, example), prompt: promptOf(page, example) };
};

const locate = async (graph: ContentGraph, studyItemId: StudyItemId, exampleId: string) => {
  const page = await graph.studyItem(studyItemId);
  const example = page?.examples.find((e) => e.id === exampleId);
  return page && isTaught(page) && example ? { page, example } : null;
};

export const createTeacher = (graph: ContentGraph) => ({
  teach: (id: StudyItemId) => teach(graph, id),
  locate: (studyItemId: StudyItemId, exampleId: string) => locate(graph, studyItemId, exampleId),
  isTaught: async (studyItemId: StudyItemId) => {
    const page = await graph.studyItem(studyItemId);
    return page !== null && isTaught(page);
  },
});

export type Teacher = ReturnType<typeof createTeacher>;
