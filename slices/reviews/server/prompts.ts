import type { ContentGraph, Example } from "@ibbun/content-graph";
import { cardOf, createDealer } from "@ibbun/content-graph/mat";
import type { Learners } from "@ibbun/learner";
import type { Mastery, Progress } from "@ibbun/progress";
import type { StudyItemId, LearnerId } from "@ibbun/shared";
import type { AnswerMode, DueResponse } from "../contract.ts";
import { isReviewable, promptOf, type Asking } from "./prompt.ts";

type Deps = { graph: ContentGraph; learners: Learners; progress: Progress; now: () => Date };

export const answerModeOf = (mastery: Mastery): AnswerMode => (mastery === "young" || mastery === "mature" ? "type" : "tap");

export const createPrompts = ({ graph, learners, progress, now }: Deps) => {
  const deal = createDealer(graph);

  const locate = async (id: StudyItemId, choose: (examples: Example[]) => Example | undefined): Promise<Asking | null> => {
    const page = await graph.studyItem(id);
    if (!page || !isReviewable(page)) return null;
    const example = choose(page.examples);
    return example ? { page, example } : null;
  };

  const ask = async (learnerId: LearnerId, found: (Asking | null)[]): Promise<DueResponse> => {
    const asking = found.filter((a) => a !== null);
    const [{ convertRomaji, explanations }, items] = await Promise.all([learners.preferences(learnerId), progress.items(learnerId)]);
    const mastery = new Map(items.map((item) => [item.studyItemId, item.mastery]));
    const mats = await deal(asking, new Set(mastery.keys()), now().toISOString().slice(0, 10));
    const reviews = asking.map((a, i) => promptOf(a, { answer: answerModeOf(mastery.get(a.page.item.id) ?? "new"), cards: mats[i]! }));
    return { preferences: { convertRomaji, explanations }, reviews };
  };

  const card = async (id: StudyItemId) => {
    const page = await graph.studyItem(id);
    return page && isReviewable(page) ? cardOf(page.item) : null;
  };

  return { locate, ask, card };
};
