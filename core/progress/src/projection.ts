import type { StudyItemId } from "@ibbun/shared";
import type { Review } from "./review.ts";
import { Scheduler } from "./scheduler.ts";

export type Mastery = "new" | "learning" | "young" | "mature" | "relearning";

export const MATURE_STABILITY_DAYS = 21;

export type ItemProgress = {
  studyItemId: StudyItemId;
  mastery: Mastery;
  known: boolean;
  introduced: boolean;
  due: Date | null;
};

const introduces = (r: Review) => Scheduler.feeds(r) || (r.kind === "learn" && r.passed);
const makesKnown = (r: Review) => r.kind === "manual" || (r.kind === "srs" && r.passed);

export const masteryOf = (known: boolean, stability: number, relearning: boolean): Mastery => {
  if (!known) return "learning";
  if (relearning) return "relearning";
  return stability >= MATURE_STABILITY_DAYS ? "mature" : "young";
};

export const introductionOf = (reviews: Review[]): Review | undefined => reviews.find(introduces);

export const project = (studyItemId: StudyItemId, reviews: Review[]): ItemProgress => {
  const first = introductionOf(reviews);
  if (!first) return { studyItemId, mastery: "new", known: false, introduced: false, due: null };
  const known = reviews.some(makesKnown);
  const schedule = Scheduler.fold(reviews.filter(Scheduler.feeds), new Date(first.at));
  return {
    studyItemId,
    mastery: masteryOf(known, schedule.stability, schedule.relearning),
    known,
    introduced: true,
    due: schedule.due,
  };
};
