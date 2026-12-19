import { describe, expect, it } from "vitest";
import { loadGenerationConfig } from "./config.ts";

describe("loadGenerationConfig", () => {
  it("defaults to 2,000,000 tokens a day with Batch Texts at half", () => {
    expect(loadGenerationConfig({})).toEqual({ dailyTokenBudget: 2_000_000, batchTextShare: 0.5, batchTextRetries: 2 });
  });

  it("reads DAILY_TOKEN_BUDGET", () => {
    expect(loadGenerationConfig({ DAILY_TOKEN_BUDGET: "500000" }).dailyTokenBudget).toBe(500_000);
  });

  it.each(["-5", "lots", "", " ", "0", "1.5", " 500", "500 ", "1e6", "0x10", "00500", "99999999999999999"])("rejects the budget %j", (budget) => {
    expect(() => loadGenerationConfig({ DAILY_TOKEN_BUDGET: budget })).toThrow(/environment/);
  });
});
