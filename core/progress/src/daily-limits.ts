import type { Review } from "./review.ts";

export type DailyLimits = { newPerDay: number | null; reviewsPerDay: number | null };
export type LeftToday = { newCards: number; reviews: number };

const DAY_MS = 86_400_000;
const utcDay = (at: Date) => Math.floor(at.getTime() / DAY_MS);

const left = (limit: number | null, done: number) => (limit === null ? Infinity : Math.max(0, limit - done));

export const leftOf = ({ newPerDay, reviewsPerDay }: DailyLimits, { introductions, log }: { introductions: Review[]; log: Review[] }, at: Date): LeftToday => {
  const today = (r: Review) => utcDay(new Date(r.at)) === utcDay(at);
  return {
    newCards: left(newPerDay, introductions.filter((r) => r.kind === "learn" && today(r)).length),
    reviews: left(reviewsPerDay, log.filter((r) => r.kind === "srs" && today(r)).length),
  };
};
