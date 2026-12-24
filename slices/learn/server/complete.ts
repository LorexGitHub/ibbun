import type { Progress } from "@ibbun/progress";
import type { LearnerId } from "@ibbun/shared";
import type { QuizAnswer } from "../contract.ts";
import { patternOf } from "@ibbun/content-graph/pattern";
import { facetsOf } from "./prompt.ts";
import { coversFacets, regrade, takenOutcomes, type FacetOutcome } from "./regrade.ts";
import type { Teacher } from "./teach.ts";

export type Graded = { answer: QuizAnswer; results: FacetOutcome[] };
export type Refusal = { status: 404 | 422; message: string };

const refuse = (status: Refusal["status"], message: string): { refusal: Refusal } => ({ refusal: { status, message } });

const gradeOne = async (locate: Teacher["locate"], answer: QuizAnswer): Promise<{ graded: Graded } | { refusal: Refusal }> => {
  const found = await locate(answer.studyItemId, answer.exampleId);
  if (!found) return refuse(404, "no such quiz question");
  const expected = facetsOf(found.page, found.example);
  if (!coversFacets(expected, answer.facets)) return refuse(422, "answer every facet of the question");
  const { id, title } = found.page.item;
  if (answer.taken !== undefined && answer.taken !== id) return refuse(422, "the quiz is not fully correct yet");
  const results = answer.taken ? takenOutcomes(expected, patternOf(title)) : regrade(expected, answer.facets);
  if (!results?.every((r) => r.outcome === "pass")) return refuse(422, "the quiz is not fully correct yet");
  return { graded: { answer, results } };
};

export const gradeQuiz = async (locate: Teacher["locate"], answers: QuizAnswer[]): Promise<{ graded: Graded[] } | { refusal: Refusal }> => {
  const graded: Graded[] = [];
  for (const answer of answers) {
    const one = await gradeOne(locate, answer);
    if ("refusal" in one) return one;
    graded.push(one.graded);
  }
  return { graded };
};

export const recordQuiz = async (progress: Progress, learnerId: LearnerId, graded: Graded[], at: Date, learnNow = false) => {
  for (const { answer, results } of graded) {
    await progress.record({
      learnerId,
      studyItemId: answer.studyItemId,
      kind: "learn",
      passed: true,
      at: at.toISOString(),
      exampleId: answer.exampleId,
      facets: results,
      attempts: answer.facets.flatMap((f) => f.attempts.map((input) => ({ facet: f.facet, input }))),
      timeToAnswerMs: answer.timeToAnswerMs,
      answeredBy: answer.taken ? "tap" : "type",
      source: learnNow ? "learn-now" : undefined,
    });
  }
};
