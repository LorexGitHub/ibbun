import type { Authoring } from "@ibbun/content-graph/authoring";
import { currentLevel } from "@ibbun/content-graph/levels";
import type { JlptLevel } from "@ibbun/shared";
import type { ItemProgress, Mastery } from "@ibbun/progress";

export const levelsByItem = async (auth: Authoring): Promise<ReadonlyMap<string, JlptLevel | null>> => {
  const candidates = await auth.rows("levelCandidate");
  const grouped = new Map<string, typeof candidates>();
  for (const c of candidates) {
    const own = grouped.get(c.studyItemId);
    grouped.set(c.studyItemId, own ? [...own, c] : [c]);
  }
  return new Map([...grouped].map(([id, own]) => [id, currentLevel(own)]));
};

const WEAKNESS: Record<Mastery, number> = { relearning: 0, learning: 1, young: 2, mature: 3, new: 4 };

const inLevel = (levels: ReadonlyMap<string, JlptLevel | null>, level: JlptLevel | "unlevelled") => (id: string) =>
  (levels.has(id) ? levels.get(id) : null) === (level === "unlevelled" ? null : level);

const dueAt = (p: ItemProgress) => (p.due ? p.due.getTime() : 0);

export const earlierItems = (
  met: readonly ItemProgress[],
  levels: ReadonlyMap<string, JlptLevel | null>,
  level: JlptLevel | "unlevelled",
  batch: readonly string[],
  count: number,
): string[] =>
  met
    .filter((p) => !batch.includes(p.studyItemId) && inLevel(levels, level)(p.studyItemId))
    .sort((a, b) => WEAKNESS[a.mastery] - WEAKNESS[b.mastery] || dueAt(a) - dueAt(b))
    .slice(0, count)
    .map((p) => p.studyItemId);

export const levelProgress = (
  met: readonly ItemProgress[],
  levels: ReadonlyMap<string, JlptLevel | null>,
  level: JlptLevel | "unlevelled",
): number => {
  const here = inLevel(levels, level);
  const metHere = met.filter((p) => here(p.studyItemId)).length;
  if (level === "unlevelled") return metHere;
  const total = [...levels.keys()].filter(here).length;
  return total ? metHere / total : 0;
};
