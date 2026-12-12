import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createContentGraph } from "@ibbun/content-graph";
import { migrateContentGraph, n5Fixture, seedContentGraph } from "@ibbun/content-graph/testing";
import { createDb, type Db } from "@ibbun/db";
import { startTestPostgres, type TestPostgres } from "@ibbun/db/testing";
import { createProgress } from "@ibbun/progress";
import { migrateProgress } from "@ibbun/progress/testing";
import { LearnerId } from "@ibbun/shared";
import { createCramApi } from "./api.ts";
import { CramItems, Question, Verdict } from "../contract.ts";

const learnerId = LearnerId.parse("00000000-0000-4000-8000-0000000000b1");
const { graph, ids } = n5Fixture();
let pg: TestPostgres;
let db: Db;

beforeAll(async () => {
  pg = await startTestPostgres();
  db = createDb(pg.url, { max: 1 });
  await migrateContentGraph(db);
  await migrateProgress(db);
  await seedContentGraph(db, graph);
}, 60_000);

afterAll(async () => {
  await db.$client.end();
  await pg.stop();
});

describe("Cram against the real Postgres stores", () => {
  it("practises a locked, never-learned Grammar Point and logs a `cram` Review that leaves Mastery and the schedule alone", async () => {
    const sessions = createFakeSessionResolver();
    const progress = createProgress(db);
    const headers = sessions.signIn({ learnerId, role: "learner" });
    const app = createCramApi({ contentGraph: createContentGraph(db), progress, sessions, now: () => new Date("2026-11-06T09:00:00.000Z") });
    const call = (path: string, body?: object) =>
      app.request(path, { method: body ? "POST" : "GET", headers: new Headers({ ...Object.fromEntries(headers), "content-type": "application/json" }), body: body ? JSON.stringify(body) : undefined });

    const points = CramItems.parse(await (await call("/items?level=N5")).json());
    expect(points.map((p) => p.id)).toContain(ids.grammar["〜です"]);
    expect((await call("/items?level=N5&type=kanji")).status).toBe(400);

    const q = Question.parse(await (await call(`/items/${ids.grammar["〜です"]}/question`)).json());
    const verdict = Verdict.parse(
      await (await call("/answers", { studyItemId: q.studyItemId, exampleId: q.exampleId, facets: [{ facet: "japanese", input: "です" }], attempts: [], hintsOpened: [], revealed: false })).json(),
    );
    expect(verdict).toMatchObject({ status: "graded", passed: true });

    expect(await progress.log(learnerId)).toMatchObject([{ kind: "cram", passed: true, studyItemId: ids.grammar["〜です"], exampleId: q.exampleId }]);
    expect(await progress.item(learnerId, ids.grammar["〜です"]!)).toMatchObject({ mastery: "new", known: false, introduced: false, due: null });
    expect(await progress.items(learnerId)).toEqual([]);
  });
});
