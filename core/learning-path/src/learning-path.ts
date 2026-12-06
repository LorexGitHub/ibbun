import { randomUUID } from "node:crypto";
import type { ContentGraph } from "@ibbun/content-graph";
import type { DbOrTx } from "@ibbun/db";
import type { Progress } from "@ibbun/progress";
import type { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { DEFAULT_CONFIG, type LearningPathConfig } from "./config.ts";
import { STRATEGIES, type Plan } from "./strategy.ts";
import { DEFAULT_ACTIVE_LEVELS, normaliseLevels, type ActiveLevel } from "./level.ts";

/** The `learning-path` core interface (docs/learning-path.md#interface). */
export type LearningPath = {
  /** Gives the Learner a random seed and the default Active Level. Call at sign-up; a second call changes nothing. */
  start(learnerId: LearnerId, tx?: DbOrTx): Promise<void>;
  activeLevels(learnerId: LearnerId, tx?: DbOrTx): Promise<ActiveLevel[]>;
  /** Replaces the Active Levels. Progress in a level is kept when it is made inactive. */
  setActiveLevels(learnerId: LearnerId, levels: ActiveLevel[], tx?: DbOrTx): Promise<ActiveLevel[]>;
  /** The next `n` Grammar Points for a Learn batch, from the Active Levels. */
  next(learnerId: LearnerId, n: number, tx?: DbOrTx): Promise<StudyItemId[]>;
  /** The next `n` Grammar Points of one level. The Active Levels stay as they are. */
  nextAt(learnerId: LearnerId, level: JlptLevel, n: number, tx?: DbOrTx): Promise<StudyItemId[]>;
  /** For Learn now: the Grammar Point itself. Empty for an item that is not on the path. */
  forItem(learnerId: LearnerId, studyItemId: StudyItemId, tx?: DbOrTx): Promise<StudyItemId[]>;
  /** For the Browse badge. */
  isLocked(learnerId: LearnerId, studyItemId: StudyItemId, tx?: DbOrTx): Promise<boolean>;
};

export type LearnerPath = { seed: string; activeLevels: ActiveLevel[] };

/** Where the seed and Active Levels live. The real one is Postgres; the fake is a Map. */
export type LearnerPathStore = {
  get(learnerId: LearnerId, tx?: DbOrTx): Promise<LearnerPath | null>;
  /** Does nothing when the Learner already has a row. */
  insert(learnerId: LearnerId, path: LearnerPath, tx?: DbOrTx): Promise<void>;
  setActiveLevels(learnerId: LearnerId, levels: ActiveLevel[], tx?: DbOrTx): Promise<void>;
};

export type LearningPathDeps = {
  store: LearnerPathStore;
  contentGraph: ContentGraph;
  progress: Progress;
  config?: LearningPathConfig;
  newSeed?: () => string;
};

export const createLearningPathOver = ({ store, contentGraph, progress, config = DEFAULT_CONFIG, newSeed = randomUUID }: LearningPathDeps): LearningPath => {
  const strategy = STRATEGIES[config.strategy];
  const learnerPath = async (learnerId: LearnerId, tx?: DbOrTx): Promise<LearnerPath> => {
    const stored = await store.get(learnerId, tx);
    if (stored) return stored;
    await store.insert(learnerId, { seed: newSeed(), activeLevels: DEFAULT_ACTIVE_LEVELS }, tx);
    return (await store.get(learnerId, tx))!;
  };
  const plan = async (learnerId: LearnerId, tx?: DbOrTx): Promise<{ plan: Plan; path: LearnerPath }> => {
    const [path, items, introduced] = await Promise.all([learnerPath(learnerId, tx), contentGraph.pathItems(), progress.introduced(learnerId, tx)]);
    return { path, plan: strategy({ items, seed: path.seed, introduced: new Set(introduced) }) };
  };
  return {
    async start(learnerId, tx) {
      await learnerPath(learnerId, tx);
    },
    activeLevels: async (learnerId, tx) => (await learnerPath(learnerId, tx)).activeLevels,
    async setActiveLevels(learnerId, levels, tx) {
      const active = normaliseLevels(levels);
      await learnerPath(learnerId, tx);
      await store.setActiveLevels(learnerId, active, tx);
      return active;
    },
    async next(learnerId, n, tx) {
      const { plan: p, path } = await plan(learnerId, tx);
      return p.next(path.activeLevels, n);
    },
    async nextAt(learnerId, level, n, tx) {
      const { plan: p } = await plan(learnerId, tx);
      return p.next([level], n);
    },
    forItem: async (learnerId, studyItemId, tx) => (await plan(learnerId, tx)).plan.forItem(studyItemId),
    isLocked: async (learnerId, studyItemId, tx) => (await plan(learnerId, tx)).plan.isLocked(studyItemId),
  };
};
