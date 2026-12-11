import type { ContentGraph } from "@ibbun/content-graph";
import type { ItemProgress, Progress, Texts } from "@ibbun/progress";
import { JLPT_LEVELS, type LearnerId, type StudyItemId } from "@ibbun/shared";
import type { Today, Unread } from "../contract.ts";

/** The size of one Learn batch, which is a Learner's own preference. */
export type BatchSize = (learnerId: LearnerId) => Promise<number>;

export type TodayDeps = { progress: Progress; texts: Texts; contentGraph: ContentGraph; batchSize: BatchSize; learnerId: LearnerId; now: Date };

const DAY_MS = 86_400_000;
const dayOf = (at: Date | string) => Math.floor(new Date(at).getTime() / DAY_MS);

/** Every visible Grammar Point of every level, as `levelList` returns them. */
const levelLists = (contentGraph: ContentGraph) =>
  Promise.all(JLPT_LEVELS.map(async (level) => ({ level, items: await contentGraph.levelList(level, "grammar_point") })));

/** Days in a row with a Review, counted back from today, or from yesterday while today is still open. Lookups are not practice. */
const streakDays = (reviewDays: Set<number>, today: number): number => {
  let day = reviewDays.has(today) ? today : today - 1;
  let streak = 0;
  for (; reviewDays.has(day); day--) streak++;
  return streak;
};

/** The scheduled items that are Grammar Points. Kanji and Words may still be in the log, but they are not Study Items any more. */
const grammarPointsOf = async (contentGraph: ContentGraph, known: Set<StudyItemId>, items: ItemProgress[]): Promise<ItemProgress[]> => {
  const flags = await Promise.all(items.map(async (p) => known.has(p.studyItemId) || (await contentGraph.studyItem(p.studyItemId))?.item.type === "grammar_point"));
  return items.filter((_, i) => flags[i]);
};

/** The Reviews due now, and failing that, the soonest one to come. */
const dueSummary = (grammarPoints: ItemProgress[], now: Date): { due: number; nextDue: string | null } => {
  const times = grammarPoints.flatMap((p) => (p.due ? [p.due.getTime()] : []));
  const due = times.filter((t) => t <= now.getTime()).length;
  const later = times.filter((t) => t > now.getTime());
  return { due, nextDue: due === 0 && later.length ? new Date(Math.min(...later)).toISOString() : null };
};

/** "Episode N waits: title →" for the oldest Unread Batch Text, and how many more wait. Only the first needs its title. */
const unreadSummary = async ({ texts, contentGraph, learnerId }: TodayDeps): Promise<Unread> => {
  const [first, ...rest] = await texts.unreadBatchTexts(learnerId);
  if (!first) return { next: null, more: 0 };
  const passage = await contentGraph.readingPassage(first.passageId);
  return { next: { id: first.id, episode: first.episode, title: passage?.title ?? "" }, more: rest.length };
};

/** What the Today screen shows one Learner at `now`. */
export const buildToday = async (deps: TodayDeps): Promise<Today> => {
  const { progress, contentGraph, batchSize, learnerId, now } = deps;
  const [lists, knownIds, scheduled, log, batch, unread] = await Promise.all([
    levelLists(contentGraph),
    progress.known(learnerId),
    progress.items(learnerId),
    progress.log(learnerId),
    batchSize(learnerId),
    unreadSummary(deps),
  ]);
  const known = new Set(knownIds);
  const listed = new Set(lists.flatMap((l) => l.items).map((item) => item.id));
  const practised = new Set(log.map((r) => dayOf(r.at)));
  return {
    ...dueSummary(await grammarPointsOf(contentGraph, listed, scheduled), now),
    unread,
    streakDays: streakDays(practised, dayOf(now)),
    levels: lists.map(({ level, items }) => ({ level, total: items.length, known: items.filter((i) => known.has(i.id)).length })),
    batchSize: batch,
  };
};
