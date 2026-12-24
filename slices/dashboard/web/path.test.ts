import { describe, expect, it } from "vitest";
import { percentKnown } from "./path.ts";

describe("percentKnown", () => {
  it("rounds the share down and reads an empty level as 0%", () => {
    expect(percentKnown({ known: 2, total: 3 })).toBe(66);
    expect(percentKnown({ known: 0, total: 0 })).toBe(0);
  });
});
