import { describe, expect, it } from "vitest";
import type { Authoring } from "@ibbun/content-graph/authoring";
import { isSpent, limitOf, poolOf, spentToday } from "./budget.ts";
import type { GenerationConfig } from "./config.ts";

const config: GenerationConfig = { dailyTokenBudget: 1_000, batchTextShare: 0.25, batchTextRetries: 2 };
const NOW = new Date("2026-11-06T15:30:00.000Z");
const MIDNIGHT = new Date("2026-11-06T00:00:00.000Z");

const authoring = (requests: { id: string; kind: string }[], runs: { requestId: string; at: Date; tokens: number }[]) =>
  ({ rows: async (table: string) => (table === "generationRequest" ? requests : runs) }) as unknown as Authoring;

describe("the daily token budget", () => {
  it("gives Batch and Practice Texts their share and everything else the rest", () => {
    expect(limitOf(config, "learner")).toBe(250);
    expect(limitOf(config, "general")).toBe(750);
  });

  it("charges learner-triggered requests to the learner pool and the rest to the general one", () => {
    expect(poolOf("batch-text")).toBe("learner");
    expect(poolOf("practice-text")).toBe("learner");
    expect(poolOf("grammar-fields")).toBe("general");
  });

  it("sums the pool's tokens since midnight UTC, counting a run at midnight sharp", async () => {
    const auth = authoring(
      [{ id: "a", kind: "batch-text" }, { id: "b", kind: "grammar-fields" }],
      [
        { requestId: "a", at: MIDNIGHT, tokens: 100 },
        { requestId: "a", at: new Date(NOW), tokens: 50 },
        { requestId: "a", at: new Date(MIDNIGHT.getTime() - 1), tokens: 999 },
        { requestId: "b", at: NOW, tokens: 7 },
      ],
    );
    expect(await spentToday(auth, "learner", NOW)).toBe(150);
    expect(await spentToday(auth, "general", NOW)).toBe(7);
  });

  it("has spent nothing when the pool ran nothing", async () => {
    expect(await spentToday(authoring([], []), "learner", NOW)).toBe(0);
  });

  it("is spent once the pool reaches its limit, and not a token before", async () => {
    const run = (tokens: number) => authoring([{ id: "a", kind: "batch-text" }], [{ requestId: "a", at: NOW, tokens }]);
    expect(await isSpent(run(249), config, "learner", NOW)).toBe(false);
    expect(await isSpent(run(250), config, "learner", NOW)).toBe(true);
  });
});
