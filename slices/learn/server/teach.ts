import type { ContentGraph } from "@ibbun/content-graph";
import type { StudyItemId } from "@ibbun/shared";
import { lessonOf } from "./lesson.ts";
import { isTaught, promptOf } from "./prompt.ts";

/** The lesson and the quiz question of a Grammar Point, or null while it has no approved Example. */
const teach = async (graph: ContentGraph, id: StudyItemId) => {
  const page = await graph.studyItem(id);
  const example = page?.examples[0];
  if (!page || !isTaught(page) || !example) return null;
  return { lesson: lessonOf(page, example), prompt: promptOf(page, example) };
};

/** The approved Example of a taught Study Item, or null when either is not there. */
const locate = async (graph: ContentGraph, studyItemId: StudyItemId, exampleId: string) => {
  const page = await graph.studyItem(studyItemId);
  const example = page?.examples.find((e) => e.id === exampleId);
  return page && isTaught(page) && example ? { page, example } : null;
};

/** Reads Study Items from the Content Graph as something Learn teaches and quizzes. */
export const createTeacher = (graph: ContentGraph) => ({
  teach: (id: StudyItemId) => teach(graph, id),
  locate: (studyItemId: StudyItemId, exampleId: string) => locate(graph, studyItemId, exampleId),
  /** Whether the Study Item is a Grammar Point, the only thing Learn teaches. */
  isTaught: async (studyItemId: StudyItemId) => {
    const page = await graph.studyItem(studyItemId);
    return page !== null && isTaught(page);
  },
});

export type Teacher = ReturnType<typeof createTeacher>;
