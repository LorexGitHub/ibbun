import { eq } from "drizzle-orm";
import type { Db } from "@ibbun/db";
import { LearnerId } from "@ibbun/shared";
import { learnerPath } from "../db/learning-path-tables.ts";
import { parseStrict } from "./parse.ts";

export type PathData = {
  learnerIds: () => Promise<LearnerId[]>;
  forget: (learnerId: LearnerId) => Promise<void>;
};

export const createPathData = (db: Db): PathData => ({
  async learnerIds() {
    const rows = await db.select({ id: learnerPath.learnerId }).from(learnerPath);
    return rows.map(({ id }) => parseStrict(LearnerId, id, "stored learner id"));
  },
  async forget(learnerId) {
    await db.delete(learnerPath).where(eq(learnerPath.learnerId, learnerId));
  },
});
