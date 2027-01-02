import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { collectMigrations, createDb, migrate } from "@ibbun/db";
import { startTestPostgres } from "@ibbun/db/testing";

const APP_URL = "http://localhost:5173";

it("removes progress and path rows that belong to no account when a guest arrives", async () => {
  const server = await startTestPostgres();
  let db = createDb(server.url, { max: 1 });
  try {
    const core = (name: string) => resolve(import.meta.dirname, "../../../core", name);
    await migrate(db.$client, await collectMigrations(["learner", "progress", "learning-path"].map(core)));
    const deleted = randomUUID();
    await db.$client.query("INSERT INTO progress.reviews (id, learner_id, study_item_id, kind, passed, at) VALUES ($1, $2, $1, 'srs', true, now())", [randomUUID(), deleted]);
    await db.$client.query("INSERT INTO learning_path.learner_path (learner_id, seed, active_levels) VALUES ($1, 's', '[]')", [deleted]);
    await db.$client.end();

    const env = { DATABASE_URL: server.url, APP_URL, AUTH_SECRET: "s".repeat(32), SHOWCASE: "1" };
    for (const [key, value] of Object.entries(env)) process.env[key] = value;
    const { createApi } = await import("./api.ts");
    const api = await createApi({ databaseUrl: server.url, appUrl: APP_URL, port: undefined, showcase: true }, env, { poolSize: 1 });
    const response = await api.request(`${APP_URL}/api/auth/sign-in/anonymous`, {
      method: "POST",
      headers: { origin: APP_URL, "content-type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: "{}",
    });

    expect(response.status).toBe(200);
    db = createDb(server.url, { max: 1 });
    const left = await db.$client.query("SELECT learner_id FROM progress.reviews UNION ALL SELECT learner_id FROM learning_path.learner_path");
    expect(left.rows).toEqual([]);
  } finally {
    await db.$client.end();
    await server.stop();
  }
}, 60_000);
