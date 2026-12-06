import type { ReadingPassage } from "@ibbun/content-graph";
import type { BatchText } from "@ibbun/progress";
import { JLPT_LEVELS } from "@ibbun/shared";
import type { EpisodeLists, TextLevel, UnreadEpisode } from "../contract.ts";

const LEVEL_ORDER: TextLevel[] = [...JLPT_LEVELS, "unlevelled"];

/** The texts whose passage is approved, with its title: a text reaches the Learner only once approved (batch-text.md#approval). */
export const readyTexts = async (
  texts: BatchText[],
  passageOf: (id: string) => Promise<ReadingPassage | null>,
): Promise<{ text: BatchText; title: string }[]> =>
  (await Promise.all(texts.map(async (text) => ({ text, passage: await passageOf(text.passageId) })))).flatMap(({ text, passage }) =>
    passage ? [{ text, title: passage.title }] : [],
  );

/**
 * The Learner's Batch Texts for Reading: the Unread ones first, oldest first, then the ones already read
 * as earlier episodes per level, easiest level first.
 */
export const episodeLists = async (
  texts: BatchText[],
  unread: ReadonlySet<string>,
  passageOf: (id: string) => Promise<ReadingPassage | null>,
): Promise<EpisodeLists> => {
  const ready = await readyTexts(texts, passageOf);
  const line = ({ text, title }: (typeof ready)[number]) => ({ id: text.id, episode: text.episode, title, at: text.at });
  const unreadLines: UnreadEpisode[] = ready
    .filter(({ text }) => unread.has(text.id))
    .sort((a, b) => a.text.at.localeCompare(b.text.at))
    .map((r) => ({ ...line(r), level: r.text.level }));
  const earlier = ready.filter(({ text }) => !unread.has(text.id));
  const levels = LEVEL_ORDER.map((level) => ({
    level,
    episodes: earlier
      .filter(({ text }) => text.level === level)
      .sort((a, b) => a.text.episode - b.text.episode)
      .map(line),
  }));
  return { unread: unreadLines, levels: levels.filter((l) => l.episodes.length > 0) };
};
