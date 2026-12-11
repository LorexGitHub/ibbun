import { describe, expect, it } from "vitest";
import { passes, SAMPLE } from "../web/sample.ts";

describe("the Review a visitor can try", () => {
  it("passes an accepted answer, whatever its case or the space around it", () => {
    expect(passes(SAMPLE, "を")).toBe(true);
    expect(passes(SAMPLE, "  WO ")).toBe(true);
  });

  it("fails anything else, an empty answer too", () => {
    expect(passes(SAMPLE, "が")).toBe(false);
    expect(passes(SAMPLE, "")).toBe(false);
    expect(passes({ ...SAMPLE, accepted: ["に", "ni"] }, "ni")).toBe(true);
  });
});
