import type { ContentGraph, Example, StudyItemSummary } from "@ibbun/content-graph";
import type { Learners } from "@ibbun/learner";
import type { Mastery, Progress } from "@ibbun/progress";
import type { JlptLevel, StudyItemId, LearnerId } from "@ibbun/shared";
import type { AnswerMode, DueResponse } from "../contract.ts";
import { dealt } from "./mat.ts";
import { askedOf, cardOf, isReviewable, promptOf, type Asking } from "./prompt.ts";

type Deps = { graph: ContentGraph; learners: Learners; progress: Progress; now: () => Date };

export const answerModeOf = (mastery: Mastery): AnswerMode => (mastery === "young" || mastery === "mature" ? "type" : "tap");

const EASIEST: JlptLevel = "N5";

const levelOf = ({ page }: Asking): JlptLevel => page.item.level ?? EASIEST;

const cardOfSummary = ({ id, label, meaning }: StudyItemSummary) => cardOf({ id, title: label, meaning: meaning ?? "" });

export const createPrompts = ({ graph, learners, progress, now }: Deps) => {
  const cardsAt = async (level: JlptLevel) => [level, (await graph.levelList(level, "grammar_point")).map(cardOfSummary)] as const;

  const locate = async (id: StudyItemId, choose: (examples: Example[]) => Example | undefined): Promise<Asking | null> => {
    const page = await graph.studyItem(id);
    if (!page || !isReviewable(page)) return null;
    const example = choose(page.examples);
    return example ? { page, example } : null;
  };

  const ask = async (learnerId: LearnerId, found: (Asking | null)[]): Promise<DueResponse> => {
    const asking = found.filter((a) => a !== null);
    const [{ convertRomaji, explanations }, items, byLevel] = await Promise.all([
      learners.preferences(learnerId),
      progress.items(learnerId),
      Promise.all([...new Set(asking.map(levelOf))].map(cardsAt)),
    ]);
    const mastery = new Map(items.map((item) => [item.studyItemId, item.mastery]));
    const cards = new Map(byLevel);
    const today = now().toISOString().slice(0, 10);
    const reviews = asking.map((a) =>
      promptOf(a, {
        answer: answerModeOf(mastery.get(a.page.item.id) ?? "new"),
        cards: dealt(askedOf(a), cards.get(levelOf(a)) ?? [], new Set(mastery.keys()), `${a.example.id} ${today}`),
      }),
    );
    return { preferences: { convertRomaji, explanations }, reviews };
  };

  const card = async (id: StudyItemId) => {
    const page = await graph.studyItem(id);
    return page && isReviewable(page) ? cardOf(page.item) : null;
  };

  return { locate, ask, card };
};
