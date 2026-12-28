import type { ContentGraph } from "@ibbun/content-graph";
import type { Progress, Texts } from "@ibbun/progress";
import { JLPT_LEVELS, type LearnerId } from "@ibbun/shared";
import type { WayUp } from "../contract.ts";

export type WayUpDeps = { progress: Progress; texts: Texts; contentGraph: ContentGraph; learnerId: LearnerId };

export const buildWayUp = async ({ progress, texts, contentGraph, learnerId }: WayUpDeps): Promise<WayUp> => {
  const [lists, items, written, unread] = await Promise.all([
    Promise.all(JLPT_LEVELS.map((level) => contentGraph.levelList(level, "grammar_point"))),
    progress.items(learnerId),
    texts.batchTexts(learnerId),
    texts.unreadBatchTexts(learnerId),
  ]);
  const met = new Map(items.map((item) => [item.studyItemId, item]));
  const waiting = new Set(unread.map((text) => text.id));
  const read = written.filter((text) => !waiting.has(text.id));
  return {
    levels: JLPT_LEVELS.map((level, at) => {
      const points = lists[at]!;
      const mine = points.flatMap(({ id }) => met.get(id) ?? []);
      const textsRead = read.filter((text) => text.level === level).length;
      return { level, total: points.length, known: mine.filter((item) => item.known).length, textsRead, started: mine.length + textsRead > 0 };
    }),
  };
};
