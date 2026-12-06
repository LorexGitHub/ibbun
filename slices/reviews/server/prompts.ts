import type { ContentGraph, Example } from "@ibbun/content-graph";
import type { Learners } from "@ibbun/learner";
import type { StudyItemId, LearnerId } from "@ibbun/shared";
import type { DueResponse, ReviewPrompt } from "../contract.ts";
import { isReviewable, promptOf } from "./prompt.ts";

/** Builds the prompts every kind of Review shares: scheduled Reviews, Wrap-Up re-asks and Ghosts. */
export const createPrompts = (graph: ContentGraph, learners: Learners) => ({
  /** The prompt of a Grammar Point through the Example `choose` picks from its approved Examples, or null when there is none. */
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

  /** The approved Example of a Grammar Point, or null when either is not there. */
  async locate(studyItemId: StudyItemId, exampleId: string) {
    const page = await graph.studyItem(studyItemId);
    const example = page?.examples.find((e) => e.id === exampleId);
    return page && isReviewable(page) && example ? { page, example } : null;
  },
});
