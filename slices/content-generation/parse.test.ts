import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseStrict, text } from "./parse.ts";

describe("parseStrict", () => {
  const Shape = z.strictObject({ n: z.number() });

  it("returns the parsed value", () => {
    expect(parseStrict(Shape, { n: 1 }, "shape")).toEqual({ n: 1 });
  });

  it("throws naming what was parsed when the input does not match", () => {
    expect(() => parseStrict(Shape, { n: "1" }, "shape")).toThrow(/^shape: /);
  });

  it("rejects an unknown key", () => {
    expect(() => parseStrict(Shape, { n: 1, extra: true }, "shape")).toThrow();
  });
});

describe("text", () => {
  it.each(["", "   ", "\n\t"])("rejects %j", (value) => {
    expect(text(10).safeParse(value).success).toBe(false);
  });

  it("rejects text over its bound", () => {
    expect(text(3).safeParse("abcd").success).toBe(false);
    expect(text(3).safeParse("abc").success).toBe(true);
  });
});
