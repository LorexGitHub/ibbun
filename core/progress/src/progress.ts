import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import { StudyItemId, type LearnerId } from "@ibbun/shared";
import { leftOf, type DailyLimits, type LeftToday } from "./daily-limits.ts";
import { Instant, nonBlank, parseStrict } from "./parse.ts";
import { introductionOf, project, type ItemProgress } from "./projection.ts";
import { completeDetail, NewReview, type Review } from "./review.ts";

export type Progress = {
  record(review: NewReview, tx?: DbOrTx): Promise<Review>;
  log(learnerId: LearnerId, studyItemId?: StudyItemId, tx?: DbOrTx): Promise<Review[]>;
  item(learnerId: LearnerId, studyItemId: StudyItemId, tx?: DbOrTx): Promise<ItemProgress>;
  items(learnerId: LearnerId, tx?: DbOrTx): Promise<ItemProgress[]>;
  due(learnerId: LearnerId, at: Date, tx?: DbOrTx): Promise<StudyItemId[]>;
  known(learnerId: LearnerId, tx?: DbOrTx): Promise<StudyItemId[]>;
  introduced(learnerId: LearnerId, tx?: DbOrTx): Promise<StudyItemId[]>;
  met(target: MetTarget, tx?: DbOrTx): Promise<boolean>;
  leftToday(learnerId: LearnerId, limits: DailyLimits, at: Date, tx?: DbOrTx): Promise<LeftToday>;
};

export type MetTarget = { exampleId: string } | { studyItemId: StudyItemId };

const MetTargetSchema = z.union([z.strictObject({ exampleId: nonBlank(100) }), z.strictObject({ studyItemId: StudyItemId })]);

export type ReviewStore = {
  append(review: Review, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, studyItemId?: StudyItemId, tx?: DbOrTx): Promise<Review[]>;
  exists(target: MetTarget, tx?: DbOrTx): Promise<boolean>;
};

export type StudyItemExists = (studyItemId: StudyItemId, tx?: DbOrTx) => Promise<boolean>;

const groupByItem = (reviews: Review[]) => {
  const byItem = new Map<StudyItemId, Review[]>(reviews.map((r) => [r.studyItemId, []]));
  for (const r of reviews) byItem.get(r.studyItemId)!.push(r);
  return byItem;
};

export const createProgressOver = (store: ReviewStore, newId: () => string, studyItemExists?: StudyItemExists): Progress => {
  const items = async (learnerId: LearnerId, tx?: DbOrTx) =>
    [...groupByItem(await store.read(learnerId, undefined, tx))]
      .map(([id, reviews]) => project(id, reviews))
      .filter((p) => p.introduced);
  const ids = (list: ItemProgress[]) => list.map((p) => p.studyItemId);
  return {
    async record(input, tx) {
      const parsed = parseStrict(NewReview, input, "review");
      if (studyItemExists && !(await studyItemExists(parsed.studyItemId, tx))) throw new Error(`review: unknown Study Item ${parsed.studyItemId}`);
      const review: Review = { ...parsed, ...completeDetail(parsed), at: new Date(parsed.at).toISOString(), id: newId() };
      await store.append(review, tx);
      return review;
    },
    log: (learnerId, studyItemId, tx) => store.read(learnerId, studyItemId, tx),
    item: async (learnerId, studyItemId, tx) => project(studyItemId, await store.read(learnerId, studyItemId, tx)),
    items,
    async due(learnerId, at, tx) {
      const when = parseStrict(Instant, at, "at");
      const due = (await items(learnerId, tx)).filter((p) => p.due! <= when);
      return ids(due.sort((a, b) => a.due!.getTime() - b.due!.getTime()));
    },
    known: async (learnerId, tx) => ids((await items(learnerId, tx)).filter((p) => p.known)),
    introduced: async (learnerId, tx) => ids(await items(learnerId, tx)),
    met: async (target, tx) => store.exists(parseStrict(MetTargetSchema, target, "target"), tx),
    async leftToday(learnerId, limits, at, tx) {
      const when = parseStrict(Instant, at, "at");
      const unlimited = limits.newPerDay === null && limits.reviewsPerDay === null;
      const log = unlimited ? [] : await store.read(learnerId, undefined, tx);
      const introductions = [...groupByItem(log).values()].map(introductionOf).filter((first) => first !== undefined);
      return leftOf(limits, { introductions, log }, when);
    },
  };
};
