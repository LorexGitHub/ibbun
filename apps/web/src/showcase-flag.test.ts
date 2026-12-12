import { describe, expect, it } from "vitest";
import { parseShowcase } from "./showcase-flag.ts";

describe("parseShowcase", () => {
  it("reads 1 as on and 0 as off", () => {
    expect(parseShowcase("1")).toBe(true);
    expect(parseShowcase("0")).toBe(false);
  });

  it.each(["", "true", "yes", " 1", "1 ", "01", "2"])("rejects %j instead of treating it as off", (raw) => {
    expect(() => parseShowcase(raw)).toThrow(/SHOWCASE must be/);
  });
});
