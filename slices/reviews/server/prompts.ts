import type { ContentGraph, Example } from "@ibbun/content-graph";
import type { Learners } from "@ibbun/learner";
import type { StudyItemId, LearnerId } from "@ibbun/shared";
import type { DueResponse, ReviewPrompt } from "../contract.ts";
import { isReviewable, promptOf } from "./prompt.ts";

export const createPrompts = (graph: ContentGraph, learners: Learners) => ({
  async promptThrough(id: StudyItemId, choose: (examples: Example[]) => Example | undefined): Promise<ReviewPrompt | null> {
    const page = await graph.studyItem(id);
    if (!page || !isReviewable(page)) return null;
    const example = choose(page.examples);
    return example ? promptOf(page, example) : null;
  },

  async withPreferences(learnerId: LearnerId, prompts: (ReviewPrompt | null)[]): Promise<DueResponse> {
    const { convertRomaji, explanations } = await learners.preferences(learnerId);
    return { preferences: { convertRomaji, explanations }, reviews: prompts.flatMap((p) => (p ? [p] : [])) };
  },

  async locate(studyItemId: StudyItemId, exampleId: string) {
    const page = await graph.studyItem(studyItemId);
    const example = page?.examples.find((e) => e.id === exampleId);
    return page && isReviewable(page) && example ? { page, example } : null;
  },
});
