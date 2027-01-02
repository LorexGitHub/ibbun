import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { LearnerId } from "@ibbun/shared";
import { parseStrict } from "./parse.ts";
import { createStudyData } from "./study-data-postgres.ts";
import { useProgressDb } from "./tests/db.testing.ts";

const learner = () => parseStrict(LearnerId, randomUUID(), "id");

describe("Study data", () => {
  const pg = useProgressDb();

  const study = async (id: LearnerId, reviews = 1) => {
    const text = randomUUID();
    for (const statement of [
      sql`INSERT INTO progress.reviews (id, learner_id, study_item_id, kind, passed, at)
          SELECT gen_random_uuid(), ${id}, gen_random_uuid(), 'srs', true, now() FROM generate_series(1, ${reviews}::int)`,
      sql`INSERT INTO progress.texts (id, kind, learner_id, level, passage_id, at) VALUES (${text}, 'batch', ${id}, 'N5', gen_random_uuid(), now())`,
      sql`INSERT INTO progress.text_reads (text_id, learner_id, at) VALUES (${text}, ${id}, now())`,
      sql`INSERT INTO progress.lookups (id, learner_id, kind, target_id, passage_id, at) VALUES (gen_random_uuid(), ${id}, 'word', gen_random_uuid(), gen_random_uuid(), now())`,
      sql`INSERT INTO progress.cleared_levels (learner_id, level, at) VALUES (${id}, 'N5', now()), (${id}, 'N4', now())`,
      sql`INSERT INTO progress.comprehension_marks (id, learner_id, batch_text_id, grammar_point_id, occurrence, mark, at)
          VALUES (gen_random_uuid(), ${id}, ${text}, gen_random_uuid(), 0, 'understood', now())`,
      sql`INSERT INTO progress.learn_batches (id, learner_id, study_item_ids, at) VALUES (gen_random_uuid(), ${id}, '[]', now())`,
    ])
      await pg.db.execute(statement);
  };

  const rowsPerTable = async (id: LearnerId) => {
    const tables = await pg.db.execute<{ name: string }>(
      sql`SELECT table_name AS name FROM information_schema.columns WHERE table_schema = 'progress' AND column_name = 'learner_id' ORDER BY 1`,
    );
    const counts: Record<string, number> = {};
    for (const { name } of tables.rows) {
      const found = await pg.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM progress.${sql.identifier(name)} WHERE learner_id = ${id}`);
      counts[name] = found.rows[0]!.n;
    }
    return counts;
  };

  it("forgets a Learner in every table that names one, and leaves the others alone", async () => {
    const [gone, stays] = [learner(), learner()];
    await study(gone);
    await study(stays);
    const before = await rowsPerTable(stays);
    expect(Object.values(await rowsPerTable(gone)).every((n) => n > 0)).toBe(true);

    await createStudyData(pg.db).forget(gone);

    expect(new Set(Object.values(await rowsPerTable(gone)))).toEqual(new Set([0]));
    expect(await rowsPerTable(stays)).toEqual(before);
  });

  it("forgets more Reviews than one DSQL transaction may change", async () => {
    const id = learner();
    await study(id, 3_500);
    await createStudyData(pg.db).forget(id);
    expect((await rowsPerTable(id)).reviews).toBe(0);
  });

  it("can forget the same Learner twice", async () => {
    const id = learner();
    await study(id);
    await createStudyData(pg.db).forget(id);
    await expect(createStudyData(pg.db).forget(id)).resolves.toBeUndefined();
  });

  it("names each Learner with study data once, whichever table holds it", async () => {
    const [studied, lookedUp] = [learner(), learner()];
    await study(studied, 3);
    await pg.db.execute(
      sql`INSERT INTO progress.lookups (id, learner_id, kind, target_id, passage_id, at) VALUES (gen_random_uuid(), ${lookedUp}, 'word', gen_random_uuid(), gen_random_uuid(), now())`,
    );
    const ids = await createStudyData(pg.db).learnerIds();
    expect(ids.filter((id) => id === studied || id === lookedUp).sort()).toEqual([studied, lookedUp].sort());
  });
});
