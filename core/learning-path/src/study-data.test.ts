import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { LearnerId } from "@ibbun/shared";
import { learnerPath } from "../db/learning-path-tables.ts";
import { parseStrict } from "./parse.ts";
import { createPathData } from "./study-data.ts";
import { useLearningPathDb } from "./tests/db.testing.ts";

const pg = useLearningPathDb();
const learner = () => parseStrict(LearnerId, randomUUID(), "id");

it("names the Learners with a path, and forgets one without touching the others", async () => {
  const [gone, stays] = [learner(), learner()];
  await pg.db.insert(learnerPath).values([gone, stays].map((learnerId) => ({ learnerId, seed: "s", activeLevels: ["N5"] })));
  const data = createPathData(pg.db);
  expect((await data.learnerIds()).sort()).toEqual([gone, stays].sort());
  await data.forget(gone);
  await data.forget(gone);
  expect(await data.learnerIds()).toEqual([stays]);
});
