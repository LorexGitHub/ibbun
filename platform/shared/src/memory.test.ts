import { describe, expect, it, vi } from "vitest";
import { createMemory } from "./index.ts";

describe("a page's memory", () => {
  it("makes a thing once, hands the same one back by name, and shares nothing with another memory", () => {
    const memory = createMemory();
    const make = vi.fn(() => ({}));
    const first = memory.hold("a", make);
    expect(memory.hold("a", make)).toBe(first);
    expect(make).toHaveBeenCalledTimes(1);
    expect(memory.hold("b", make)).not.toBe(first);
    expect(createMemory().hold("a", make)).not.toBe(first);
  });
});
