import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ContentGraph, PathItem } from "@ibbun/content-graph";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import type { LearningPathConfig } from "../config.ts";
import { DEFAULT_ACTIVE_LEVELS } from "../level.ts";
import type { LearningPath, LearningPathDeps } from "../learning-path.ts";
import { tieBreak } from "../strategy.ts";
import { pathItem } from "./items.ts";

export type MakeLearningPath = (deps: Omit<LearningPathDeps, "store">) => Promise<LearningPath>;

const learner = () => LearnerId.parse(randomUUID());
const graphOf = (items: PathItem[]) => ({ pathItems: async () => items }) as unknown as ContentGraph;

/** Behaviour the Postgres-backed module and the fake share. */
export const learningPathContract = (make: MakeLearningPath) => {
  const n5 = [pathItem("grammar_point", "N5"), pathItem("grammar_point", "N5"), pathItem("grammar_point", "N5")];
  const n3 = pathItem("grammar_point", "N3");
  const setup = async (config?: LearningPathConfig, seeds = ["seed-a", "seed-b"]) => {
    const progress = createFakeProgress();
    const path = await make({ contentGraph: graphOf([...n5, n3]), progress, config, newSeed: () => seeds.shift()! });
    return { progress, path };
  };
  const byHash = (seed: string, items: PathItem[]) => [...items].sort((x, y) => tieBreak(seed, x.id).localeCompare(tieBreak(seed, y.id))).map((i) => i.id);
  const learn = (l: LearnerId, id: string) => ({ learnerId: l, studyItemId: StudyItemId.parse(id), kind: "learn" as const, passed: true, at: "2026-11-06T00:00:00Z" });

  describe("Active Levels", () => {
    it("start as N5, whether or not start was called", async () => {
      const { path } = await setup();
      const [a, b] = [learner(), learner()];
      await path.start(a);
      expect(await path.activeLevels(a)).toEqual(DEFAULT_ACTIVE_LEVELS);
      expect(await path.activeLevels(b)).toEqual(DEFAULT_ACTIVE_LEVELS);
    });

    it("are replaced, in level order without duplicates, and kept per Learner", async () => {
      const { path } = await setup();
      const [a, b] = [learner(), learner()];
      expect(await path.setActiveLevels(a, ["unlevelled", "N3", "N5", "N3"])).toEqual(["N5", "N3", "unlevelled"]);
      expect(await path.activeLevels(a)).toEqual(["N5", "N3", "unlevelled"]);
      expect(await path.activeLevels(b)).toEqual(DEFAULT_ACTIVE_LEVELS);
      expect(await path.setActiveLevels(a, [])).toEqual([]);
      expect(await path.next(a, 5)).toEqual([]);
    });
  });

  describe("the seed", () => {
    it("is set once per Learner and orders ties", async () => {
      const points = Array.from({ length: 6 }, () => pathItem("grammar_point", "N5"));
      const seeds = ["s1", "s2", "s3"];
      const path = await make({ contentGraph: graphOf(points), progress: createFakeProgress(), newSeed: () => seeds.shift()! });
      const [a, b] = [learner(), learner()];
      await path.start(a);
      await path.start(a);
      expect(await path.next(a, 6)).toEqual(byHash("s1", points));
      expect(await path.next(b, 6)).toEqual(byHash("s2", points));
    });
  });

  describe("next, forItem and isLocked", () => {
    it("read introduced items from progress and pull in no dependencies", async () => {
      const { path, progress } = await setup(undefined, ["x"]);
      const l = learner();
      const order = byHash("x", n5);
      expect(await path.next(l, 2)).toEqual(order.slice(0, 2));
      await progress.record(learn(l, order[0]!));
      expect(await path.next(l, 1)).toEqual([order[1]]);
      expect(await path.isLocked(l, order[0]!)).toBe(false);
      expect(await path.isLocked(l, order[1]!)).toBe(false);
      expect(await path.isLocked(l, order[2]!)).toBe(true);
      expect(await path.forItem(l, order[2]!)).toEqual([order[2]]);
    });

    it("go round the Active Levels, easiest first", async () => {
      const { path } = await setup(undefined, ["x"]);
      const l = learner();
      await path.setActiveLevels(l, ["N3", "N5"]);
      expect(await path.next(l, 3)).toEqual([byHash("x", n5)[0], n3.id, byHash("x", n5)[1]]);
    });

    it("nextAt draws from one level only. The Active Levels stay as they are", async () => {
      const { path } = await setup();
      const l = learner();
      expect(await path.nextAt(l, "N3", 5)).toEqual([n3.id]);
      expect(await path.nextAt(l, "N2", 5)).toEqual([]);
      expect(await path.activeLevels(l)).toEqual(DEFAULT_ACTIVE_LEVELS);
    });

    it("use the strategy the config names", async () => {
      const { path } = await setup({ strategy: "grammar-v2" }, ["x"]);
      expect(await path.next(learner(), 1)).toEqual([byHash("x", n5)[0]]);
    });
  });
};
