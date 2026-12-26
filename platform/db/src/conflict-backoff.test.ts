import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, expect, it, vi } from "vitest";
import { retryConflicts } from "./conflict.ts";

vi.mock("node:timers/promises", () => ({ setTimeout: vi.fn(async () => undefined) }));
afterEach(() => vi.restoreAllMocks());

it("waits a random share of a doubling delay between attempts", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  const conflict = Object.assign(new Error("clash"), { code: "40001" });
  await expect(retryConflicts(() => Promise.reject(conflict))).rejects.toBe(conflict);
  expect(vi.mocked(sleep).mock.calls.map(([ms]) => ms)).toEqual([5, 10, 20, 40, 80]);
});
