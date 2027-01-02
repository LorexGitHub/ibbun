import { inArray } from "drizzle-orm";
import type { Db } from "@ibbun/db";
import type { LearnerId } from "@ibbun/shared";
import * as t from "../db/learner-tables.ts";

export type StudyData = {
  learnerIds: () => Promise<LearnerId[]>;
  forget: (learnerId: LearnerId) => Promise<void>;
};

const LEARNERS_AT_ONCE = 20;

export const forgetEverywhere = async (studyData: StudyData[], learnerId: LearnerId): Promise<void> => {
  for (const data of studyData) await data.forget(learnerId);
};

export const forgetDeletedLearners = async (db: Db, studyData: StudyData[]): Promise<void> => {
  // why: study data is read before the accounts, so a Learner who signs up in between is never taken for a deleted one
  const studied = [...new Set((await Promise.all(studyData.map((data) => data.learnerIds()))).flat())];
  const accounts = await db.select({ id: t.learners.id }).from(t.learners).where(inArray(t.learners.id, studied));
  const existing = new Set(accounts.map(({ id }) => id));
  const deleted = studied.filter((id) => !existing.has(id));
  for (const id of deleted.slice(0, LEARNERS_AT_ONCE)) await forgetEverywhere(studyData, id);
};
