import type { ReadingPassage } from "@ibbun/content-graph";
import type { BatchText } from "@ibbun/progress";
import { JLPT_LEVELS, type StudyItemId } from "@ibbun/shared";
import type { CardFace, EpisodeLists, Lead, TextLevel, UnreadEpisode } from "../contract.ts";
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

const leadOf = async ({ text, passage }: Ready, facesOf: (ids: StudyItemId[]) => Promise<CardFace[]>): Promise<Lead> => {
  const batch = new Set(text.studyItemIds);
  return { opening: passage.sentences.slice(0, 1).map((s) => s.text).join(""), cards: await facesOf(pointsIn(passage).filter((id) => batch.has(id))) };
};

export const episodeLists = async (
  texts: BatchText[],
  unread: ReadonlySet<string>,
  passageOf: (id: string) => Promise<ReadingPassage | null>,
  facesOf: (ids: StudyItemId[]) => Promise<CardFace[]>,
): Promise<EpisodeLists> => {
  const ready = await readyTexts(texts, passageOf);
  const line = ({ text, title }: Ready) => ({ id: text.id, episode: text.episode, title, at: text.at });
  const waiting = ready.filter(({ text }) => unread.has(text.id)).sort(oldestFirst);
  const unreadLines: UnreadEpisode[] = waiting.map((r) => ({ ...line(r), level: r.text.level }));
  const [first] = waiting;
  const earlier = ready.filter(({ text }) => !unread.has(text.id));
  const levels = LEVEL_ORDER.map((level) => ({
    level,
    episodes: earlier
      .filter(({ text }) => text.level === level)
      .sort((a, b) => a.text.episode - b.text.episode)
      .map(line),
  }));
  return { lead: first ? await leadOf(first, facesOf) : null, unread: unreadLines, levels: levels.filter((l) => l.episodes.length > 0) };
};
