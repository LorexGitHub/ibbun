import type { ContentGraph } from "@ibbun/content-graph";
import type { Progress, Texts } from "@ibbun/progress";
import type { JlptLevel, LearnerId } from "@ibbun/shared";
import type { LevelPage } from "../contract.ts";

export type LevelDeps = { progress: Progress; texts: Texts; contentGraph: ContentGraph; learnerId: LearnerId; now: Date; level: JlptLevel };

/** How many of the Learner's Batch Texts at this level they have finished. */
const textsRead = async (texts: Texts, learnerId: LearnerId, level: JlptLevel): Promise<number> => {
  const here = (await texts.batchTexts(learnerId)).filter((t) => t.level === level);
  const readAt = await Promise.all(here.map((t) => texts.readAt(learnerId, t.id)));
  return readAt.filter((at) => at !== null).length;
};

/** What one JLPT Level's page shows one Learner at `now`. */
export const buildLevel = async ({ progress, texts, contentGraph, learnerId, now, level }: LevelDeps): Promise<LevelPage> => {
  const [grammarPoints, knownIds, dueIds, read] = await Promise.all([
    contentGraph.levelList(level, "grammar_point"),
    progress.known(learnerId),
    progress.due(learnerId, now),
    textsRead(texts, learnerId, level),
  ]);
  const known = new Set(knownIds);
  const due = new Set(dueIds);
  return {
    level,
    grammarPoint: { total: grammarPoints.length, known: grammarPoints.filter((g) => known.has(g.id)).length },
    due: grammarPoints.filter((g) => due.has(g.id)).length,
    textsRead: read,
  };
};
