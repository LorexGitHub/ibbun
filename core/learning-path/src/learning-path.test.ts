import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { ContentGraph } from "@ibbun/content-graph";
import { transaction } from "@ibbun/db";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId } from "@ibbun/shared";
import { createFakeLearningPath } from "./fake-learning-path.ts";
import { createLearningPathOver } from "./learning-path.ts";
import { createLearningPath } from "./learning-path-postgres.ts";
import { useLearningPathDb } from "./tests/db.testing.ts";
import { learningPathContract } from "./tests/learning-path.contract.ts";

describe("LearningPath, real", () => {
  const pg = useLearningPathDb();
  learningPathContract(async (deps) => createLearningPath(pg.db, deps));

  it("writes inside the caller's transaction", async () => {
    const path = createLearningPath(pg.db, { contentGraph: { pathItems: async () => [] } as unknown as ContentGraph, progress: createFakeProgress() });
    const l = randomUUID() as LearnerId;
    await path.start(l);
    await expect(
      transaction(pg.db, async (tx) => {
        await path.setActiveLevels(l, ["N3", "N2"], tx);
        expect(await path.activeLevels(l, tx)).toEqual(["N3", "N2"]);
        throw new Error("roll back");
      }),
    ).rejects.toThrow("roll back");
    expect(await path.activeLevels(l)).toEqual(["N5"]);
  });
});

describe("LearningPath, fake", () => {
  learningPathContract(async (deps) => createFakeLearningPath(deps));
});

describe("a stored row that fails the schema", () => {
  const graph = { pathItems: async () => [] } as unknown as ContentGraph;
  const bad = [
    { seed: "", activeLevels: ["N5"] },
    { seed: "s", activeLevels: ["N5", "N5"] },
    { seed: "s", activeLevels: ["N9"] },
    { seed: "s", activeLevels: ["N5:grammar_point"] },
    { seed: "s", activeLevels: ["N5"], extra: true },
  ];

  it("is an error from the module over any store", async () => {
    for (const row of bad) {
      const path = createLearningPathOver({ contentGraph: graph, progress: createFakeProgress(), store: { get: async () => row as never, insert: async () => {}, setActiveLevels: async () => {} } });
      await expect(path.activeLevels(randomUUID() as LearnerId)).rejects.toThrow();
    }
  });

  const pg = useLearningPathDb();

  it("is an error from the real store", async () => {
    const path = createLearningPath(pg.db, { contentGraph: graph, progress: createFakeProgress() });
    for (const [seed, levels] of [["", "{N5}"], ["s", "{N5,N5}"], ["s", "{N9}"], ["s", "{N5:grammar_point}"]] as const) {
      const id = randomUUID();
      await pg.db.execute(sql`INSERT INTO learning_path.learner_path (learner_id, seed, active_levels) VALUES (${id}, ${seed}, ${levels}::text[])`);
      await expect(path.activeLevels(id as LearnerId)).rejects.toThrow();
    }
  });
});

describe("a first read that races another writer", () => {
  const graph = { pathItems: async () => [] } as unknown as ContentGraph;
  const racing = (reads: unknown[]) => {
    let call = 0;
    const store = { get: async () => (reads[call++] ?? null) as never, insert: async () => {}, setActiveLevels: async () => {} };
    return createLearningPathOver({ contentGraph: graph, progress: createFakeProgress(), store, newSeed: () => "mine" });
  };

  it("adopts the row the winner stored", async () => {
    const path = racing([null, { seed: "theirs", activeLevels: ["N3"] }]);
    expect(await path.activeLevels(randomUUID() as LearnerId)).toEqual(["N3"]);
  });

  it("falls back to its own seed's defaults when the row is still absent", async () => {
    const path = racing([null, null]);
    expect(await path.activeLevels(randomUUID() as LearnerId)).toEqual(["N5"]);
  });
});

describe("the Active Levels migration", () => {
  const pg = useLearningPathDb();
  const migration = readFileSync(resolve(import.meta.dirname, "../db/migrations/20261201090000_learning_path_active_levels.sql"), "utf8");

  it("rewrites saved Track keys, drops other types, and gives a Learner left with none N5", async () => {
    await pg.db.execute(sql`ALTER TABLE learning_path.learner_path RENAME COLUMN active_levels TO active_tracks`);
    const saved: Record<string, string[]> = {
      grammar: ["N5:grammar_point", "N5:kanji", "N3:grammar_point"],
      unordered: ["unlevelled:grammar_point", "N1:grammar_point", "N4:grammar_point"],
      dropped: ["N5:kanji", "N4:word", "N2:listening_clip"],
      empty: [],
    };
    const ids = Object.fromEntries(Object.keys(saved).map((name) => [name, randomUUID()]));
    for (const [name, keys] of Object.entries(saved)) {
      await pg.db.execute(sql`INSERT INTO learning_path.learner_path (learner_id, seed, active_tracks) VALUES (${ids[name]!}, 's', ${`{${keys.join(",")}}`}::text[])`);
    }
    await pg.db.execute(sql.raw(`SET search_path TO learning_path; ${migration}`));
    const rows = await pg.db.execute<{ learner_id: string; active_levels: string[] }>(sql`SELECT learner_id, active_levels FROM learning_path.learner_path`);
    const levels = (name: string) => rows.rows.find((r) => r.learner_id === ids[name])!.active_levels;
    expect(levels("grammar")).toEqual(["N5", "N3"]);
    expect(levels("unordered")).toEqual(["N4", "N1", "unlevelled"]);
    expect(levels("dropped")).toEqual(["N5"]);
    expect(levels("empty")).toEqual(["N5"]);
  });
});
