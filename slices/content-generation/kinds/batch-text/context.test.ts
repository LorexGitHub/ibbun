import { parseStrict } from "../../parse.ts";
import { describe, expect, it } from "vitest";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { randomUUID } from "node:crypto";
import { InvalidReason } from "../passage/reason.ts";
import { contextOf, reasonOf } from "./context.ts";

describe("the batch on a Generation Request", () => {
  const context = { learnerId: parseStrict(LearnerId, randomUUID(), "learner id"), level: "N3" as const, itemIds: [parseStrict(StudyItemId, randomUUID(), "study item id")] };

  it("round-trips through the request's reason", () => {
    expect(contextOf(reasonOf(context))).toEqual(context);
  });

  it("is null for a reason that is not ours", () => {
    expect(contextOf("suspended")).toBeNull();
  });

  it.each([
    ["is not JSON", "batch-text {not json"],
    ["has an invalid level", 'batch-text {"level":"N9"}'],
    ["has a key it should not", `batch-text ${JSON.stringify({ ...context, extra: 1 })}`],
    ["has no items", `batch-text ${JSON.stringify({ ...context, itemIds: [] })}`],
    ["has too many items", `batch-text ${JSON.stringify({ ...context, itemIds: Array.from({ length: 501 }, () => randomUUID()) })}`],
  ])("is refused for our reason that %s", (_, reason) => {
    expect(() => contextOf(reason)).toThrow(InvalidReason);
  });
});
