import type { LearningPath } from "@ibbun/learning-path";
import type { StudyItemId } from "@ibbun/shared";
import type { Refusal } from "../server/actions.ts";
import type { Teacher } from "../server/teach.ts";

export const createNowIds =
  ({ teacher, learningPath }: { teacher: Teacher; learningPath: LearningPath }) =>
  async (learnerId: Parameters<LearningPath["forItem"]>[0], id: StudyItemId): Promise<StudyItemId[] | { refusal: Refusal }> => {
    if (!(await teacher.isTaught(id))) return { refusal: { status: 404, message: "no such Study Item" } };
    return learningPath.forItem(learnerId, id);
  };
