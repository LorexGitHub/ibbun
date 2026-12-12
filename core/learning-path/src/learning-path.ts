import { randomUUID } from "node:crypto";
import type { ContentGraph } from "@ibbun/content-graph";
import type { DbOrTx } from "@ibbun/db";
import type { Progress } from "@ibbun/progress";
import { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { DEFAULT_CONFIG, LearningPathConfigSchema, type LearningPathConfig } from "./config.ts";
import { ActiveLevelSet, BatchSize, Seed, StoredPath } from "./inputs.ts";
import { DEFAULT_ACTIVE_LEVELS, normaliseLevels, type ActiveLevel } from "./level.ts";
import { parseStrict } from "./parse.ts";
import { STRATEGIES, type Plan } from "./strategy.ts";

export type LearningPath = {
  start(learnerId: LearnerId, tx?: DbOrTx): Promise<void>;
  activeLevels(learnerId: LearnerId, tx?: DbOrTx): Promise<ActiveLevel[]>;
  setActiveLevels(learnerId: LearnerId, levels: ActiveLevel[], tx?: DbOrTx): Promise<ActiveLevel[]>;
  next(learnerId: LearnerId, n: number, tx?: DbOrTx): Promise<StudyItemId[]>;
  nextAt(learnerId: LearnerId, level: JlptLevel, n: number, tx?: DbOrTx): Promise<StudyItemId[]>;
  forItem(learnerId: LearnerId, studyItemId: StudyItemId, tx?: DbOrTx): Promise<StudyItemId[]>;
  isLocked(learnerId: LearnerId, studyItemId: StudyItemId, tx?: DbOrTx): Promise<boolean>;
};

export type LearnerPath = { seed: string; activeLevels: ActiveLevel[] };

export type StoredLearnerPath = { seed: string; activeLevels: string[] };

export type LearnerPathStore = {
  get(learnerId: LearnerId, tx?: DbOrTx): Promise<StoredLearnerPath | null>;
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
  const strategy = STRATEGIES[parseStrict(LearningPathConfigSchema, config, "config").strategy];
  const read = async (learnerId: LearnerId, tx?: DbOrTx): Promise<LearnerPath | null> => {
    const stored = await store.get(learnerId, tx);
    return stored && parseStrict(StoredPath, stored, "stored learner path");
  };
  const learnerPath = async (learnerId: LearnerId, tx?: DbOrTx): Promise<LearnerPath> => {
    const stored = await read(learnerId, tx);
    if (stored) return stored;
    const seed = parseStrict(Seed, newSeed(), "seed");
    await store.insert(learnerId, { seed, activeLevels: DEFAULT_ACTIVE_LEVELS }, tx);
    return (await read(learnerId, tx)) || { seed, activeLevels: DEFAULT_ACTIVE_LEVELS };
  };
  const plan = async (learnerId: LearnerId, tx?: DbOrTx): Promise<{ plan: Plan; path: LearnerPath }> => {
    const [path, items, introduced] = await Promise.all([learnerPath(learnerId, tx), contentGraph.pathItems(), progress.introduced(learnerId, tx)]);
    return { path, plan: strategy({ items, seed: path.seed, introduced: new Set(introduced) }) };
  };
  const learner = (id: LearnerId) => parseStrict(LearnerId, id, "learnerId");
  const item = (id: StudyItemId) => parseStrict(StudyItemId, id, "studyItemId");
  const batch = (n: number) => parseStrict(BatchSize, n, "n");
  return {
    async start(learnerId, tx) {
      await learnerPath(learner(learnerId), tx);
    },
    activeLevels: async (learnerId, tx) => (await learnerPath(learner(learnerId), tx)).activeLevels,
    async setActiveLevels(learnerId, levels, tx) {
      const id = learner(learnerId);
      const active = normaliseLevels(parseStrict(ActiveLevelSet, levels, "levels"));
      await learnerPath(id, tx);
      await store.setActiveLevels(id, active, tx);
      return active;
    },
    async next(learnerId, n, tx) {
      const [id, count] = [learner(learnerId), batch(n)];
      const { plan: p, path } = await plan(id, tx);
      return p.next(path.activeLevels, count);
    },
    async nextAt(learnerId, level, n, tx) {
      const [id, jlpt, count] = [learner(learnerId), parseStrict(JlptLevel, level, "level"), batch(n)];
      const { plan: p } = await plan(id, tx);
      return p.next([jlpt], count);
    },
    forItem: async (learnerId, studyItemId, tx) => (await plan(learner(learnerId), tx)).plan.forItem(item(studyItemId)),
    isLocked: async (learnerId, studyItemId, tx) => (await plan(learner(learnerId), tx)).plan.isLocked(item(studyItemId)),
  };
};
