import { createHash } from "node:crypto";
import type { PathItem } from "@ibbun/content-graph";
import type { StudyItemId } from "@ibbun/shared";
import { levelOfItem, normaliseLevels, type ActiveLevel } from "./level.ts";

export type PathInput = { items: PathItem[]; seed: string; introduced: ReadonlySet<string> };

export type Plan = {
  next(active: ActiveLevel[], n: number): StudyItemId[];
  forItem(id: string): StudyItemId[];
  isLocked(id: string): boolean;
};

export type Strategy = (input: PathInput) => Plan;

// why: hashing the id with the seed keeps an item's place stable when other items are added
export const tieBreak = (seed: string, id: string) => createHash("sha256").update(`${seed}:${id}`).digest("hex");

const grammarPoints = (items: PathItem[]) => new Map(items.filter((i) => i.type === "grammar_point" && !i.suspended).map((i) => [i.id as string, i]));

const demandOf = (points: Map<string, PathItem>, item: PathItem) =>
  item.demonstrates.filter((id) => points.get(id)?.level === item.level).length;

const pendingByLevel = (points: Map<string, PathItem>, { seed, introduced }: PathInput) => {
  const levels = new Map<ActiveLevel, PathItem[]>();
  [...points.values()]
    .filter((i) => !introduced.has(i.id))
    .map((item) => ({ item, demand: demandOf(points, item), tie: tieBreak(seed, item.id) }))
    .sort((a, b) => a.demand - b.demand || a.tie.localeCompare(b.tie))
    .forEach(({ item }) => {
      const level = levelOfItem(item);
      levels.set(level, [...(levels.get(level) || []), item]);
    });
  return levels;
};

const roundRobin = (queues: PathItem[][], n: number): StudyItemId[] =>
  queues
    .flatMap((queue) => queue.map((item, round) => ({ id: item.id, round })))
    .sort((a, b) => a.round - b.round)
    .map(({ id }) => id)
    .slice(0, n);

export const grammarV2: Strategy = (input) => {
  const points = grammarPoints(input.items);
  const known = new Set(input.items.map((i) => i.id as string));
  const pending = pendingByLevel(points, input);
  return {
    next: (active, n) => roundRobin(normaliseLevels(active).map((level) => pending.get(level) || []), n),
    forItem: (id) => (points.has(id) ? [points.get(id)!.id] : []),
    isLocked(id) {
      if (!known.has(id)) return true;
      const item = points.get(id);
      return !input.introduced.has(id) && (!item || pending.get(levelOfItem(item))![0]!.id !== id);
    },
  };
};

export const STRATEGIES = { "grammar-v2": grammarV2 } as const;
export type StrategyName = keyof typeof STRATEGIES;
