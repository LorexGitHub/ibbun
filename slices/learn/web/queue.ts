import type { StudyItemId } from "@ibbun/shared";
import type { Facet, QuizAnswer, QuizPrompt } from "../contract.ts";

export type Given = { facet: Facet; input: string; passed: boolean; attempts: string[] };

export type Reply = { given: Given[]; taken?: StudyItemId; timeToAnswerMs: number };

export type Quiz = {
  asked: number;
  queue: QuizPrompt[];
  tries: Record<string, Partial<Record<Facet, string[]>>>;
  answers: QuizAnswer[];
};

export const startQuiz = (queue: QuizPrompt[]): Quiz => ({ asked: 0, queue, tries: {}, answers: [] });

export const isFinished = (quiz: Quiz) => quiz.queue.length === 0;

export const answered = (quiz: Quiz, { given, taken, timeToAnswerMs }: Reply): Quiz => {
  const [prompt, ...rest] = quiz.queue;
  if (!prompt) return quiz;
  const asked = quiz.asked + 1;
  const id = prompt.studyItemId;
  const before = quiz.tries[id] || {};
  const triesOf = (g: Given) => [...(before[g.facet] || []), ...g.attempts, ...(g.passed ? [] : [g.input])];
  if (given.every((g) => g.passed)) {
    const facets = given.map((g) => ({ facet: g.facet, input: g.input, attempts: triesOf(g) }));
    return { ...quiz, asked, queue: rest, answers: [...quiz.answers, { studyItemId: id, exampleId: prompt.exampleId, facets, ...(taken && { taken }), timeToAnswerMs }] };
  }
  const tries = { ...before, ...Object.fromEntries(given.map((g) => [g.facet, triesOf(g)])) };
  return { ...quiz, asked, queue: [...rest, prompt], tries: { ...quiz.tries, [id]: tries } };
};
