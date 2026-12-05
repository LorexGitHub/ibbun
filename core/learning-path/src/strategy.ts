import { createHash } from "node:crypto";
import type { PathItem } from "@ibbun/content-graph";
import type { StudyItemId } from "@ibbun/shared";
import { levelOfItem, normaliseLevels, type ActiveLevel } from "./level.ts";

/** What a strategy orders over: the visible Study Items, the Learner's seed and what they have introduced. */
export type PathInput = { items: PathItem[]; seed: string; introduced: ReadonlySet<string> };

/** One Learner's Learning Path at one moment. */
export type Plan = {
  /** The next `n` Grammar Points from the Active Levels, one level at a time in rounds. */
  next(active: ActiveLevel[], n: number): StudyItemId[];
  /** The Grammar Point itself, for Learn now. Empty for an item that is not on the path. */
  forItem(id: string): StudyItemId[];
  isLocked(id: string): boolean;
};

export type Strategy = (input: PathInput) => Plan;

/** The per-Learner tie-break: stable for an item, so a new item never reshuffles the others. */
export const tieBreak = (seed: string, id: string) => createHash("sha256").update(`${seed}:${id}`).digest("hex");

/** Every visible, studyable Grammar Point, by id. Suspended ones (no approved Example) are not on the path. */
const grammarPoints = (items: PathItem[]) => new Map(items.filter((i) => i.type === "grammar_point" && !i.suspended).map((i) => [i.id as string, i]));

/** How many other same-level Grammar Points an item's approved Examples demonstrate. Fewer needs less other grammar. */
const demandOf = (points: Map<string, PathItem>, item: PathItem) =>
  item.demonstrates.filter((id) => points.get(id)?.level === item.level).length;

/** Each level's Grammar Points not yet introduced, in strict order. */
const pendingByLevel = (points: Map<string, PathItem>, { seed, introduced }: PathInput) => {
  const levels = new Map<ActiveLevel, PathItem[]>();
  [...points.values()]
    .filter((i) => !introduced.has(i.id))
    .map((item) => ({ item, demand: demandOf(points, item), tie: tieBreak(seed, item.id) }))
    .sort((a, b) => a.demand - b.demand || a.tie.localeCompare(b.tie))
    .forEach(({ item }) => {
      const level = levelOfItem(item);
      levels.set(level, [...(levels.get(level) ?? []), item]);
    });
  return levels;
};

/** Rounds over the level queues, one item each, until `n` items are offered or every queue is empty. */
const roundRobin = (queues: PathItem[][], n: number): StudyItemId[] => {
  const rounds = Math.max(0, ...queues.map((q) => q.length));
  return Array.from({ length: rounds }, (_, i) => queues.flatMap((q) => (q[i] ? [q[i].id] : [])))
    .flat()
    .slice(0, n);
};

/**
 * `grammar-v2` (docs/learning-path.md): Grammar Points by how much other same-level grammar their Examples need, then
 * the Learner's seed. No dependencies are pulled into a batch.
 */
export const grammarV2: Strategy = (input) => {
  const points = grammarPoints(input.items);
  const known = new Set(input.items.map((i) => i.id as string));
  const pending = pendingByLevel(points, input);
  return {
    next: (active, n) => roundRobin(normaliseLevels(active).map((level) => pending.get(level) ?? []), n),
    forItem: (id) => (points.has(id) ? [points.get(id)!.id] : []),
    isLocked(id) {
      if (!known.has(id)) return true;
      const item = points.get(id);
      return !input.introduced.has(id) && (!item || pending.get(levelOfItem(item))?.[0]?.id !== id);
    },
  };
};

/** Every strategy version ever deployed that can still run. One config value picks the live one. */
export const STRATEGIES = { "grammar-v2": grammarV2 } as const;
export type StrategyName = keyof typeof STRATEGIES;
