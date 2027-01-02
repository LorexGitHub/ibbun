import { SAMPLE_STORIES, type ReadingPassage } from "@ibbun/content-graph";
import type { BatchText } from "@ibbun/progress";
import type { JlptLevel, StudyItemId } from "@ibbun/shared";
import type { LevelledEpisode, MetIn, SampleStory, Story } from "../contract.ts";
import { pointsIn } from "./cards.ts";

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

const levelled = ({ text, title }: Ready): LevelledEpisode => ({ id: text.id, episode: text.episode, title, at: text.at, level: text.level });

export const metIn = async (texts: BatchText[], id: StudyItemId, passageOf: (id: string) => Promise<ReadingPassage | null>): Promise<MetIn> => {
  const ready = await readyTexts(texts, passageOf);
  return { texts: ready.filter(({ passage }) => pointsIn(passage).includes(id)).sort(oldestFirst).reverse().map(levelled) };
};

export const samplesOf = async (passageOf: (id: string) => Promise<ReadingPassage | null>): Promise<SampleStory[]> => {
  const { level, passageIds } = SAMPLE_STORIES;
  const passages = await Promise.all(passageIds.map(passageOf));
  return passages.flatMap((passage) => (passage ? [{ id: passage.id, title: passage.title, level }] : []));
};

export const sampleLevel = (passageId: string): JlptLevel | null => (SAMPLE_STORIES.passageIds.some((id) => id === passageId) ? SAMPLE_STORIES.level : null);

export const storiesOf = async (texts: BatchText[], unread: ReadonlySet<string>, passageOf: (id: string) => Promise<ReadingPassage | null>): Promise<Story[]> =>
  (await readyTexts(texts, passageOf)).map((ready) => ({ ...levelled(ready), opening: openingOf(ready), read: !unread.has(ready.text.id) }));
