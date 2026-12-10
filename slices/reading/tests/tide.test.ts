import { describe, expect, it } from "vitest";
import { DRY_ROOM, READING_TIDES, reachedEnd, readingWater, scrollToDry, shareOf } from "../web/tide.ts";

describe("readingWater", () => {
  it("keeps a low band of 8-15% that rises with how far the Learner has read", () => {
    expect(READING_TIDES).toEqual({ low: 0.08, high: 0.15 });
    expect(readingWater(0.4)).toEqual({ low: 0.08, high: 0.15, at: 0.4 });
  });
});

describe("shareOf", () => {
  it("is how far the text is scrolled, between 0 and 1", () => {
    expect(shareOf({ top: 0, height: 1000, visible: 400 })).toBe(0);
    expect(shareOf({ top: 300, height: 1000, visible: 400 })).toBe(0.5);
    expect(shareOf({ top: 600, height: 1000, visible: 400 })).toBe(1);
    expect(shareOf({ top: 1, height: 401, visible: 400 })).toBe(1);
  });
  it("stays within 0 and 1 when the scroller overshoots", () => {
    expect(shareOf({ top: -20, height: 1000, visible: 400 })).toBe(0);
    expect(shareOf({ top: 900, height: 1000, visible: 400 })).toBe(1);
  });
  it("is 0 for a text that fits", () => {
    expect(shareOf({ top: 0, height: 300, visible: 300 })).toBe(0);
    expect(shareOf({ top: 0, height: 200, visible: 300 })).toBe(0);
  });
});

describe("reachedEnd", () => {
  it("is true within reach of the foot, and not before", () => {
    expect(reachedEnd({ top: 576, height: 1000, visible: 400 })).toBe(true);
    expect(reachedEnd({ top: 575, height: 1000, visible: 400 })).toBe(false);
    expect(reachedEnd({ top: 0, height: 1000, visible: 400 })).toBe(false);
  });
  it("is true for a text that fits", () => {
    expect(reachedEnd({ top: 0, height: 300, visible: 300 })).toBe(true);
  });
});

describe("scrollToDry", () => {
  it("scrolls the tapped word up when the water would cover it", () => {
    expect(scrollToDry({ wordBottom: 500, glossTop: 500 })).toBe(DRY_ROOM);
    expect(scrollToDry({ wordBottom: 620, glossTop: 500 })).toBe(120 + DRY_ROOM);
  });
  it("leaves a word that stays dry where it is", () => {
    expect(scrollToDry({ wordBottom: 400, glossTop: 500 })).toBe(0);
    expect(scrollToDry({ wordBottom: 500 - DRY_ROOM, glossTop: 500 })).toBe(0);
  });
});
