import type { ReadingPassage } from "@ibbun/content-graph";
import type { BatchText } from "@ibbun/progress";
import type { StudyItemId } from "@ibbun/shared";
import type { LevelledEpisode, MetIn, Story } from "../contract.ts";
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

export const storiesOf = async (texts: BatchText[], unread: ReadonlySet<string>, passageOf: (id: string) => Promise<ReadingPassage | null>): Promise<Story[]> =>
  (await readyTexts(texts, passageOf)).map((ready) => ({ ...levelled(ready), opening: openingOf(ready), read: !unread.has(ready.text.id) }));
