import type { ContentGraph } from "@ibbun/content-graph";
import type { DailyLimits, ItemProgress, Progress, Texts } from "@ibbun/progress";
import { JLPT_LEVELS, type LearnerId, type StudyItemId } from "@ibbun/shared";
import type { Today, Unread } from "../contract.ts";

export type StudyPace = DailyLimits & { batchSize: number };
export type PaceOf = (learnerId: LearnerId) => Promise<StudyPace>;

export type TodayDeps = { progress: Progress; texts: Texts; contentGraph: ContentGraph; pace: PaceOf; learnerId: LearnerId; now: Date };

const DAY_MS = 86_400_000;
const dayOf = (at: Date | string) => Math.floor(new Date(at).getTime() / DAY_MS);

const levelLists = (contentGraph: ContentGraph) =>
  Promise.all(JLPT_LEVELS.map(async (level) => ({ level, items: await contentGraph.levelList(level, "grammar_point") })));

const streakDays = (reviewDays: Set<number>, today: number): number => {
  let day = reviewDays.has(today) ? today : today - 1;
  let streak = 0;
  for (; reviewDays.has(day); day--) streak++;
  return streak;
};

const grammarPointsOf = async (contentGraph: ContentGraph, known: Set<StudyItemId>, items: ItemProgress[]): Promise<ItemProgress[]> => {
  const flags = await Promise.all(items.map(async (p) => known.has(p.studyItemId) || (await contentGraph.studyItem(p.studyItemId))?.item.type === "grammar_point"));
  return items.filter((_, i) => flags[i]);
};

const dueSummary = (grammarPoints: ItemProgress[], now: Date): { due: number; nextDue: string | null } => {
  const times = grammarPoints.flatMap((p) => (p.due ? [p.due.getTime()] : []));
  const due = times.filter((t) => t <= now.getTime()).length;
  const later = times.filter((t) => t > now.getTime());
  return { due, nextDue: due === 0 && later.length ? new Date(Math.min(...later)).toISOString() : null };
};

const unreadSummary = async ({ texts, contentGraph, learnerId }: TodayDeps): Promise<Unread> => {
  const [first, ...rest] = await texts.unreadBatchTexts(learnerId);
  if (!first) return { next: null, more: 0 };
  const passage = await contentGraph.readingPassage(first.passageId);
  return { next: { id: first.id, episode: first.episode, title: passage?.title ?? "", opening: passage?.sentences[0]?.text ?? "" }, more: rest.length };
};

export const buildToday = async (deps: TodayDeps): Promise<Today> => {
  const { progress, contentGraph, pace, learnerId, now } = deps;
  const [lists, knownIds, scheduled, log, { batchSize, left }, unread] = await Promise.all([
    levelLists(contentGraph),
    progress.known(learnerId),
    progress.items(learnerId),
    progress.log(learnerId),
    pace(learnerId).then(async (chosen) => ({ batchSize: chosen.batchSize, left: await progress.leftToday(learnerId, chosen, now) })),
    unreadSummary(deps),
  ]);
  const known = new Set(knownIds);
  const listed = new Set(lists.flatMap((l) => l.items).map((item) => item.id));
  const practised = new Set(log.map((r) => dayOf(r.at)));
  const { due, nextDue } = dueSummary(await grammarPointsOf(contentGraph, listed, scheduled), now);
  return {
    due: Math.min(due, left.reviews),
    nextDue,
    unread,
    streakDays: streakDays(practised, dayOf(now)),
    levels: lists.map(({ level, items }) => ({ level, total: items.length, known: items.filter((i) => known.has(i.id)).length })),
    batchSize: Math.min(batchSize, left.newCards),
  };
};
