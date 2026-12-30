import type { ContentGraph } from "@ibbun/content-graph";
import { BatchTextGenerate, groupBatchTextPoints } from "@ibbun/content-graph/jobs";
import { patternOf } from "@ibbun/content-graph/pattern";
import type { Jobs } from "@ibbun/jobs";
import type { Texts } from "@ibbun/progress";
import type { LearnerId, StudyItemId } from "@ibbun/shared";
import { BATCH_TEXT_LIMIT_24H } from "../contract.ts";
import { batchLevel, sameItems } from "./reading.ts";

type StoryRequestDeps = { contentGraph: ContentGraph; texts: Texts; jobs: Pick<Jobs, "enqueue">; now: () => Date };

export const createStoryRequests = ({ contentGraph, texts, jobs, now }: StoryRequestDeps) => {
  const cardsOf = async (ids: StudyItemId[]) => {
    const pages = await Promise.all(ids.map((id) => contentGraph.studyItem(id)));
    return ids.flatMap((studyItemId, i) => {
      const page = pages[i];
      return page ? [{ studyItemId, pattern: patternOf(page.item.title), meaning: page.item.meaning, formation: page.item.formation }] : [];
    });
  };

  // why: a story asked for at the start of a lesson must get the same points when the quiz ends, in whatever order it was answered
  const setsOf = async (batches: readonly (readonly StudyItemId[])[]) => {
    // why: a Grammar Point retired since its batch can't be written about
    const taught = await Promise.all(batches.map((ids) => cardsOf([...ids].sort())));
    return groupBatchTextPoints(taught.map((cards) => cards.map((card) => card.studyItemId)));
  };

  const ask = async (learnerId: LearnerId, batches: readonly (readonly StudyItemId[])[]) => {
    const [sets, texted, recent] = await Promise.all([setsOf(batches), texts.batchTexts(learnerId), texts.countLast24h(learnerId, "batch", now())]);
    const left = Math.max(0, BATCH_TEXT_LIMIT_24H - recent);
    const isWritten = (set: StudyItemId[]) => texted.some((text) => sameItems(text.studyItemIds, set));
    const fresh = sets.filter((set) => !isWritten(set)).slice(0, left);
    for (const itemIds of fresh) await jobs.enqueue(BatchTextGenerate, { learnerId, level: await batchLevel(contentGraph, itemIds), itemIds });
    return { first: sets.find((set) => isWritten(set) || fresh.includes(set)), left };
  };

  return { ask, cardsOf };
};
