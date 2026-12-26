import type { StudyItemId } from "@ibbun/shared";

const MAX_POINTS = 5;

const seamsOf = (batches: readonly (readonly StudyItemId[])[]) => {
  const seen = new Set<StudyItemId>();
  return new Set(batches.map((batch) => batch.reduce((all, id) => all.add(id), seen).size));
};

export const groupBatchTextPoints = (batches: readonly (readonly StudyItemId[])[]): StudyItemId[][] => {
  const points = [...new Set(batches.flat())];
  if (points.length === 0) return [];
  const texts = Math.ceil(points.length / MAX_POINTS);
  const size = Math.floor(points.length / texts);
  const larger = points.length % texts;
  const seams = seamsOf(batches);
  const splits = (ends: number[]) => ends.filter((end) => !seams.has(end)).length;

  // why: index n holds the ends of the texts so far that split the fewest batches with n texts one point larger
  let best: number[][] = [[]];
  for (let text = 1; text <= texts; text++) {
    best = Array.from({ length: Math.min(text, larger) + 1 }, (_, n) => {
      const before = [best[n], best[n - 1]].filter((ends) => ends !== undefined);
      return [...before.reduce((a, b) => (splits(b) < splits(a) ? b : a)), text * size + n];
    });
  }
  const ends = best[larger]!;
  return ends.map((end, i) => points.slice(ends[i - 1] ?? 0, end));
};
