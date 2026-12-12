import { createEmptyCard, fsrs, Rating, State, type Card } from "ts-fsrs";
import type { Review } from "./review.ts";

// why: FSRS-6 default weights, no fuzz, so replays of the log agree
const engine = fsrs({
  request_retention: 0.9,
  maximum_interval: 365,
  enable_fuzz: false,
  enable_short_term: true,
  learning_steps: ["4h"],
  relearning_steps: ["4h"],
});

export type Schedule = {
  due: Date;
  stability: number;
  relearning: boolean;
};

export const Scheduler = {
  feeds: (review: Review) => review.kind === "srs" || review.kind === "manual",
  fold(reviews: Review[], start: Date): Schedule {
    let card: Card = createEmptyCard(start);
    for (const r of reviews) {
      const grade = r.kind === "manual" ? Rating.Easy : r.passed ? Rating.Good : Rating.Again;
      card = engine.next(card, new Date(r.at), grade).card;
    }
    return { due: card.due, stability: card.stability, relearning: card.state === State.Relearning };
  },
};
