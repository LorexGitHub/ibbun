import { SAMPLE_STORIES, type ReadingPassage } from "@ibbun/content-graph";
import type { BatchText } from "@ibbun/progress";
import { JLPT_LEVELS, type JlptLevel, type StudyItemId } from "@ibbun/shared";
import type { EpisodeLists, LevelledEpisode, MetIn, SampleStory, TextLevel } from "../contract.ts";
import { pointsIn } from "./cards.ts";

const LEVEL_ORDER: TextLevel[] = [...JLPT_LEVELS, "unlevelled"];

export const readyTexts = async (
  texts: BatchText[],
  passageOf: (id: string) => Promise<ReadingPassage | null>,
): Promise<{ text: BatchText; title: string; passage: ReadingPassage }[]> =>
  (await Promise.all(texts.map(async (text) => ({ text, passage: await passageOf(text.passageId) })))).flatMap(({ text, passage }) =>
    passage ? [{ text, title: passage.title, passage }] : [],
  );

type Ready = Awaited<ReturnType<typeof readyTexts>>[number];

const oldestFirst = (a: Ready, b: Ready) => a.text.at.localeCompare(b.text.at);

const OPENING_SENTENCES = 2;

const openingOf = ({ passage }: Ready) => passage.sentences.slice(0, OPENING_SENTENCES).map((s) => s.text).join("");

const line = ({ text, title }: Ready) => ({ id: text.id, episode: text.episode, title, at: text.at });

const levelled = (ready: Ready): LevelledEpisode => ({ ...line(ready), level: ready.text.level });

export const metIn = async (texts: BatchText[], id: StudyItemId, passageOf: (id: string) => Promise<ReadingPassage | null>): Promise<MetIn> => {
  const ready = await readyTexts(texts, passageOf);
  return { texts: ready.filter(({ passage }) => pointsIn(passage).includes(id)).sort(oldestFirst).reverse().map(levelled) };
};

export const samplesAt = async (asked: JlptLevel | undefined, passageOf: (id: string) => Promise<ReadingPassage | null>): Promise<SampleStory[]> => {
  const { level, passageIds } = SAMPLE_STORIES;
  if (asked !== undefined && asked !== level) return [];
  const passages = await Promise.all(passageIds.map(passageOf));
  return passages.flatMap((passage) => (passage ? [{ id: passage.id, title: passage.title, level }] : []));
};

export const sampleLevel = (passageId: string): JlptLevel | null => (SAMPLE_STORIES.passageIds.some((id) => id === passageId) ? SAMPLE_STORIES.level : null);

export const episodeLists = async (
  texts: BatchText[],
  unread: ReadonlySet<string>,
  passageOf: (id: string) => Promise<ReadingPassage | null>,
): Promise<Omit<EpisodeLists, "stories" | "samples">> => {
  const ready = await readyTexts(texts, passageOf);
  const waiting = ready.filter(({ text }) => unread.has(text.id)).sort(oldestFirst);
  const [first] = waiting;
  const earlier = ready.filter(({ text }) => !unread.has(text.id));
  const levels = LEVEL_ORDER.map((level) => ({
    level,
    episodes: earlier
      .filter(({ text }) => text.level === level)
      .sort((a, b) => a.text.episode - b.text.episode)
      .map(line),
  }));
  return { lead: first ? { opening: openingOf(first) } : null, unread: waiting.map(levelled), levels: levels.filter((l) => l.episodes.length > 0) };
};
