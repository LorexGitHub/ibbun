import { describe, expect, it } from "vitest";
import { fit, SMALLEST_PX } from "./fit.ts";

const box = (needs: (size: number) => { width: number; height: number }) => {
  const style = { fontSize: "" };
  const now = () => needs(parseFloat(style.fontSize));
  return {
    style,
    clientWidth: 300,
    clientHeight: 100,
    get scrollWidth() {
      return now().width;
    },
    get scrollHeight() {
      return now().height;
    },
  };
};

const sizeOf = (needs: Parameters<typeof box>[0]) => {
  const it = box(needs);
  fit(it, 40);
  return it.style.fontSize;
};

describe("fit", () => {
  it("keeps the largest size when the text fits", () => expect(sizeOf(() => ({ width: 300, height: 100 }))).toBe("40px"));
  it("shrinks until the text fits across", () => expect(sizeOf((size) => ({ width: size * 12, height: 0 }))).toBe("25px"));
  it("shrinks until the text fits down", () => expect(sizeOf((size) => ({ width: 0, height: size * 5 }))).toBe("20px"));
  it("stops at the smallest readable size", () => expect(sizeOf(() => ({ width: 999, height: 0 }))).toBe(`${SMALLEST_PX}px`));
});
