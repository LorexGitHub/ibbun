import type { Progress } from "@ibbun/progress";
import type { LearnerId, StudyItemId } from "@ibbun/shared";
import type { CompleteRequest, CompleteResponse, SkipRequest } from "../contract.ts";
import type { Cadence } from "./cadence.ts";
import { gradeQuiz, recordQuiz, type Refusal } from "./complete.ts";
import type { Teacher } from "./teach.ts";

export type { Refusal };

export const createActions = ({ teacher, progress, cadence, now }: { teacher: Teacher; progress: Progress; cadence: Cadence; now: () => Date }) => {
  const skip = async (learnerId: LearnerId, request: SkipRequest): Promise<{ studyItemId: StudyItemId } | { refusal: Refusal }> => {
    const { studyItemId, now: learnNow } = request;
    if (!(await teacher.isTaught(studyItemId))) return { refusal: { status: 404, message: "no such Study Item" } };
    const source = learnNow ? "learn-now" : "learn-skip";
    await progress.record({ learnerId, studyItemId, kind: "manual", passed: true, at: now().toISOString(), source });
    return { studyItemId };
  };

  const complete = async (learnerId: LearnerId, request: CompleteRequest): Promise<CompleteResponse | { refusal: Refusal }> => {
    const checked = await gradeQuiz(teacher.locate, request.answers);
    if ("refusal" in checked) return checked;
    await recordQuiz(progress, learnerId, checked.graded, now(), request.now === true);
    const learned = [...new Set(checked.graded.map((g) => g.answer.studyItemId))];
    return { recorded: checked.graded.length, story: await cadence.completed(learnerId, learned) };
  };

  return { skip, complete };
};
