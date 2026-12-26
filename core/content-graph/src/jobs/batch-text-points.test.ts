import type { StudyItemId } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { groupBatchTextPoints } from "@ibbun/content-graph/jobs";

const point = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as StudyItemId;
const batchesOf = (...sizes: number[]) => {
  let next = 0;
  return sizes.map((size) => Array.from({ length: size }, () => point(next++)));
};
const sizes = (texts: unknown[][]) => texts.map((t) => t.length);

describe("splitting the points of Learn batches into Batch Texts", () => {
  it.each([
    [9, [5, 4]],
    [10, [5, 5]],
    [12, [4, 4, 4]],
    [15, [5, 5, 5]],
    [3, [3]],
    [6, [3, 3]],
    [7, [4, 3]],
    [11, [4, 4, 3]],
  ])("shares %i points of one batch out as %j", (total, expected) => {
    expect(sizes(groupBatchTextPoints(batchesOf(total)))).toEqual(expected);
  });

  it.each(Array.from({ length: 25 }, (_, i) => [i + 1]))("keeps every one of %i points once, in the order learned", (total) => {
    const [batch] = batchesOf(total);
    const texts = groupBatchTextPoints([batch!]);
    expect(texts.flat()).toEqual(batch);
    const fewest = [6, 7, 11].includes(total) ? 3 : Math.min(total, 4);
    for (const size of sizes(texts)) {
      expect(size).toBeLessThanOrEqual(5);
      expect(size).toBeGreaterThanOrEqual(fewest);
    }
  });

  it.each([
    [[4, 5], [4, 5]],
    [[5, 4], [5, 4]],
    [[3, 3, 3], [5, 4]],
    [[4, 5, 5], [4, 5, 5]],
    [[5, 4, 5], [5, 4, 5]],
    [[4, 5, 4, 5], [4, 5, 4, 5]],
    [[5, 5, 5], [5, 5, 5]],
    [[2, 2, 5], [4, 5]],
  ])("cuts batches of %j where that splits the fewest, into %j", (batches, expected) => {
    expect(sizes(groupBatchTextPoints(batchesOf(...batches)))).toEqual(expected);
  });

  it("uses a point learned in two batches once", () => {
    const [first] = batchesOf(4);
    const again = [point(3), point(10), point(11), point(12), point(13), point(14)];
    expect(groupBatchTextPoints([first!, again])).toEqual([first, again.slice(1)]);
  });

  it("makes no text of no points", () => {
    expect(groupBatchTextPoints([])).toEqual([]);
  });
});
