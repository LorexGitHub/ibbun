import { describe, expect, it } from "vitest";
import { z } from "zod";
import { strict } from "./strict.ts";

describe("strict", () => {
  const Named = z.strictObject({ name: z.string().min(1) });

  it("returns the parsed value", () => {
    expect(strict(Named, { name: "a" })).toEqual({ name: "a" });
  });

  it("throws a readable message naming the field", () => {
    expect(() => strict(Named, { name: "" })).toThrow(/name/);
  });

  it("refuses an unknown key", () => {
    expect(() => strict(Named, { name: "a", extra: 1 })).toThrow(/extra/);
  });
});
