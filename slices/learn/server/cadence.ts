import type { ContentGraph } from "@ibbun/content-graph";
import type { Jobs } from "@ibbun/jobs";
import type { Learners } from "@ibbun/learner";
import type { LearnBatches, Texts } from "@ibbun/progress";
import { storiesFor, type LearnerId, type Stories, type StudyItemId } from "@ibbun/shared";
import type { NextText, StoryStart } from "../contract.ts";
import { createStoryRequests } from "./story-requests.ts";

export type CadenceDeps = {
  contentGraph: ContentGraph;
  learners: Learners;
  learnBatches: LearnBatches;
  texts: Texts;
  jobs: Pick<Jobs, "enqueue">;
  now: () => Date;
};

export const createCadence = ({ contentGraph, learners, learnBatches, texts, jobs, now }: CadenceDeps) => {
  const waiting = async (learnerId: LearnerId) => {
    const [batches, { batchTextEvery }] = await Promise.all([learnBatches.untriggered(learnerId), learners.preferences(learnerId)]);
    return { batches, every: batchTextEvery };
  };

  const { ask, cardsOf } = createStoryRequests({ contentGraph, texts, jobs, now });

  const stories = async (learnerId: LearnerId): Promise<Stories> =>
    storiesFor(process.env.SHOWCASE, process.env.SHOWCASE_STORIES, (await learners.get(learnerId))?.guest !== false);

  const count = async (learnerId: LearnerId, studyItemIds: StudyItemId[]): Promise<StoryStart> => {
    await learnBatches.complete({ learnerId, studyItemIds, at: now().toISOString() });
    const { batches, every } = await waiting(learnerId);
    if (batches.length < every) return { status: "counting" };
    const { first, left } = await ask(learnerId, batches.map((b) => b.studyItemIds));
    // why: marked last, so a queue that is down leaves the batches waiting; a text asked for twice is written once
    await learnBatches.trigger(learnerId, batches.map((b) => b.id), now());
    if (first) return { status: "writing", cards: await cardsOf(first) };
    return { status: left === 0 ? "limit" : "counting" };
  };

  const whenOn = async <T>(learnerId: LearnerId, otherwise: T, work: () => Promise<T>): Promise<T> => {
    try {
      return (await stories(learnerId)) === "on" ? await work() : otherwise;
    } catch (error) {
      // why: the Reviews are already stored, and a failed answer would make the Learner send the quiz again
      console.error("the Batch Text trigger failed:", error);
      return otherwise;
    }
  };

  return {
    stories,
    async next(learnerId: LearnerId): Promise<NextText> {
      const { batches, every } = await waiting(learnerId);
      return { done: batches.length, every };
    },
    starting: (learnerId: LearnerId, nextBatch: () => Promise<StudyItemId[]>): Promise<void> =>
      whenOn(learnerId, undefined, async () => {
        const { batches, every } = await waiting(learnerId);
        if (batches.length + 1 >= every) await ask(learnerId, [...batches.map((b) => b.studyItemIds), await nextBatch()]);
      }),
    completed: (learnerId: LearnerId, studyItemIds: StudyItemId[]): Promise<StoryStart> =>
      whenOn<StoryStart>(learnerId, { status: "counting" }, () => count(learnerId, studyItemIds)),
  };
};

export type Cadence = ReturnType<typeof createCadence>;
