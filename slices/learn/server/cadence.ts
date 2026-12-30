import type { ContentGraph } from "@ibbun/content-graph";
import { BatchTextGenerate, groupBatchTextPoints } from "@ibbun/content-graph/jobs";
import { patternOf } from "@ibbun/content-graph/pattern";
import type { Jobs } from "@ibbun/jobs";
import type { Learners } from "@ibbun/learner";
import type { LearnBatches, Texts } from "@ibbun/progress";
import { storiesFor, type LearnerId, type Stories, type StudyItemId } from "@ibbun/shared";
import { BATCH_TEXT_LIMIT_24H, type NextText, type StoryStart } from "../contract.ts";
import { batchLevel } from "./reading.ts";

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

  const stories = async (learnerId: LearnerId): Promise<Stories> =>
    storiesFor(process.env.SHOWCASE, process.env.SHOWCASE_STORIES, (await learners.get(learnerId))?.guest !== false);

  const cardsOf = async (ids: StudyItemId[]) => {
    const pages = await Promise.all(ids.map((id) => contentGraph.studyItem(id)));
    return ids.flatMap((studyItemId, i) => {
      const page = pages[i];
      return page ? [{ studyItemId, pattern: patternOf(page.item.title), meaning: page.item.meaning, formation: page.item.formation }] : [];
    });
  };

  const count = async (learnerId: LearnerId, studyItemIds: StudyItemId[]): Promise<StoryStart> => {
    await learnBatches.complete({ learnerId, studyItemIds, at: now().toISOString() });
    const { batches, every } = await waiting(learnerId);
    if (batches.length < every) return { status: "counting" };
    const left = Math.max(0, BATCH_TEXT_LIMIT_24H - (await texts.countLast24h(learnerId, "batch", now())));
    // why: a Grammar Point retired since its batch can't be written about
    const taught = await Promise.all(batches.map((b) => cardsOf(b.studyItemIds)));
    const sets = groupBatchTextPoints(taught.map((cards) => cards.map((card) => card.studyItemId))).slice(0, left);
    for (const itemIds of sets) await jobs.enqueue(BatchTextGenerate, { learnerId, level: await batchLevel(contentGraph, itemIds), itemIds });
    // why: marked last, so a queue that is down leaves the batches waiting; a text asked for twice is written once
    await learnBatches.trigger(learnerId, batches.map((b) => b.id), now());
    const [first] = sets;
    if (first) return { status: "writing", cards: await cardsOf(first) };
    return { status: left === 0 ? "limit" : "counting" };
  };

  return {
    stories,
    async next(learnerId: LearnerId): Promise<NextText> {
      const { batches, every } = await waiting(learnerId);
      return { done: batches.length, every };
    },
    async completed(learnerId: LearnerId, studyItemIds: StudyItemId[]): Promise<StoryStart> {
      try {
        if ((await stories(learnerId)) !== "on") return { status: "counting" };
        return await count(learnerId, studyItemIds);
      } catch (error) {
        // why: the Reviews are already stored, and a failed answer would make the Learner send the quiz again
        console.error("the Batch Text trigger failed:", error);
        return { status: "counting" };
      }
    },
  };
};

export type Cadence = ReturnType<typeof createCadence>;
