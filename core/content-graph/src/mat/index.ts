import type { JlptLevel, StudyItemId } from "@ibbun/shared";
import { GAP_MARK, patternOf } from "../pattern/index.ts";
import type { ContentGraph, Example, GrammarPoint, StudyItemPage, StudyItemSummary } from "../read.ts";

export const MAT_SIZE = 8;

export type GrabCard = { studyItemId: StudyItemId; pattern: string; meaning: string };

export type Asking = { page: StudyItemPage; example: Example };

export type Asked = { target: GrabCard; answers: string[]; linked: StudyItemId[] };

const COMMON_WORDS = new Set(
  "the that this these for and not but one with from after such used use when something someone doing done action actions verb noun adjective sentence phrase express expresses expressing expressed indicate indicates indicating emphasizes means meaning idea".split(" "),
);

const wordsOf = (meaning: string) => [...meaning.toLowerCase().matchAll(/[a-z]{3,}/gu)].map(([word]) => word).filter((word) => !COMMON_WORDS.has(word));

const occursIn = (pattern: string, text: string): boolean => {
  let from = 0;
  return pattern.split(GAP_MARK).every((part) => {
    const at = text.indexOf(part, from);
    from = at + part.length;
    return at >= 0;
  });
};

// why: stored answers do not list every pattern that fits, so any overlap keeps a card off the mat
const mayAlsoFit = ({ target, answers, linked }: Asked) => {
  const words = new Set(wordsOf(target.meaning));
  return (card: GrabCard) =>
    linked.includes(card.studyItemId) ||
    [target.pattern, ...answers].some((text) => occursIn(card.pattern, text)) ||
    occursIn(target.pattern, card.pattern) ||
    wordsOf(card.meaning).some((word) => words.has(word));
};

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const hash = (text: string) => [...text].reduce((sum, c) => Math.imul(sum ^ c.codePointAt(0)!, FNV_PRIME) >>> 0, FNV_OFFSET);

const shuffled = (cards: GrabCard[], seed: string) =>
  cards.map((card) => ({ card, order: hash(`${card.studyItemId} ${seed}`) })).sort((a, b) => a.order - b.order).map(({ card }) => card);

const onePerPattern = (cards: GrabCard[]) => [...new Map([...cards].reverse().map((card) => [card.pattern, card])).values()].reverse();

export const dealt = (asked: Asked, others: GrabCard[], met: ReadonlySet<StudyItemId>, seed: string): GrabCard[] => {
  const fits = mayAlsoFit(asked);
  const fair = shuffled(others.filter((card) => card.studyItemId !== asked.target.studyItemId && !fits(card)), seed);
  const metFirst = onePerPattern([...fair.filter((c) => met.has(c.studyItemId)), ...fair.filter((c) => !met.has(c.studyItemId))]);
  return shuffled([asked.target, ...metFirst.slice(0, MAT_SIZE - 1)], `${seed} places`);
};

export const cardOf = ({ id, title, meaning }: Pick<GrammarPoint, "id" | "title" | "meaning">): GrabCard => ({ studyItemId: id, pattern: patternOf(title), meaning });

export const askedOf = ({ page, example }: Asking): Asked => ({
  target: cardOf(page.item),
  answers: [
    example.sentence.text.slice(example.target.start, example.target.end),
    ...example.accepted.flatMap((a) => (a.reading ? [a.written, a.reading] : [a.written])),
    ...example.alternates.map((a) => a.written),
  ],
  linked: page.links.map((link) => link.grammarPoint.id),
});

const EASIEST: JlptLevel = "N5";

const levelOf = ({ page }: Asking): JlptLevel => (page.item.level === null ? EASIEST : page.item.level);

const cardOfSummary = ({ id, label, meaning }: StudyItemSummary) => cardOf({ id, title: label, meaning: meaning === null ? "" : meaning });

export const createDealer = (graph: Pick<ContentGraph, "levelList">) => async (asking: Asking[], met: ReadonlySet<StudyItemId>, day: string): Promise<GrabCard[][]> => {
  const levels = [...new Set(asking.map(levelOf))];
  const cards = new Map(await Promise.all(levels.map(async (level) => [level, (await graph.levelList(level, "grammar_point")).map(cardOfSummary)] as const)));
  return asking.map((a) => dealt(askedOf(a), cards.get(levelOf(a))!, met, `${a.example.id} ${day}`));
};
