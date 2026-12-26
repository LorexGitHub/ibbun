import { expect, it, vi } from "vitest";

const loaded = vi.hoisted(() => ({ client: 0 }));
vi.mock("../../../../platform/db/src/client.ts", () => {
  loaded.client += 1;
  return {};
});

const trials = import.meta.glob("../../../../slices/*/trial/index.ts");

it("loads every slice's trial without the Postgres client, which cannot start in a browser", async () => {
  expect(Object.keys(trials)).not.toEqual([]);
  await Promise.all(Object.values(trials).map((load) => load()));
  expect(loaded.client).toBe(0);
});
