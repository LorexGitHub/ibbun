import { describe, expect, it } from "vitest";
import { emptyGraph } from "../../graph.ts";
import { memoryStore } from "../store.ts";
import { metered } from "./meter.ts";

const MIB_4 = 4 * 1024 * 1024;
const rows = (count: number) => Array.from({ length: count }, (_, i) => ({ recordId: String(i), version: 2 }));
const ofBytes = (bytes: number) => [{ id: "x".repeat(bytes - JSON.stringify([{ id: "" }]).length) }] as never;

const meter = (limit: number) => metered(memoryStore(emptyGraph()), limit);

describe("what a step has changed", () => {
  it("is full at its row limit, not before", async () => {
    const m = meter(3);
    await m.store.insert("recordVersion", rows(2));
    expect(m.full()).toBe(false);
    await m.store.insert("recordVersion", rows(1));
    expect(m.full()).toBe(true);
  });

  it.each<[string, (m: ReturnType<typeof meter>) => Promise<unknown>]>([
    ["an update", (m) => m.store.update("recordVersion", { recordId: "0" }, { version: 3 })],
    ["a version bump", (m) => m.store.forceBumpVersion("0")],
  ])("counts %s as one row", async (_, change) => {
    const m = meter(1);
    expect(m.full()).toBe(false);
    await change(m);
    expect(m.full()).toBe(true);
  });

  it("counts every row a removal takes", async () => {
    const m = meter(4);
    await m.store.insert("recordVersion", rows(2));
    await m.store.remove("recordVersion", { version: 2 });
    expect(m.full()).toBe(true);
  });

  it("is full at 4 MiB, not a byte before", async () => {
    const under = meter(1000);
    await under.store.insert("word", ofBytes(MIB_4 - 1));
    expect(under.full()).toBe(false);
    const at = meter(1000);
    await at.store.insert("word", ofBytes(MIB_4));
    expect(at.full()).toBe(true);
  });
});
