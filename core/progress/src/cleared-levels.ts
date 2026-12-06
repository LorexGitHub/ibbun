import type { DbOrTx } from "@ibbun/db";
import type { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";

/**
 * A JLPT Level is cleared when every levelled Grammar Point of it is Known (docs/adr/0013-practice-texts-after-a-cleared-level.md).
 * The caller reads the level's Grammar Points from `content-graph`, without Suspended or Retired ones.
 * A level with no Grammar Point is not cleared.
 */
export const isLevelCleared = (levelGrammarPointIds: readonly StudyItemId[], knownIds: readonly StudyItemId[]): boolean => {
  const known = new Set(knownIds);
  return levelGrammarPointIds.length > 0 && levelGrammarPointIds.every((id) => known.has(id));
};

export type ClearedLevel = { level: JlptLevel; at: string };

/** The `progress` interface that makes a Cleared Level stay cleared. Unlevelled has no level to clear, so it is not a `JlptLevel`. */
export type ClearedLevels = {
  /**
   * Whether the level is cleared now or was before. The first time `isLevelCleared` passes, it records `at`;
   * a Grammar Point that joins the level later does not take the clear away.
   */
  check(
    learnerId: LearnerId,
    level: JlptLevel,
    levelGrammarPointIds: readonly StudyItemId[],
    knownIds: readonly StudyItemId[],
    at: Date,
    tx?: DbOrTx,
  ): Promise<boolean>;
  /** The levels the Learner has cleared, in level order. */
  levels(learnerId: LearnerId, tx?: DbOrTx): Promise<ClearedLevel[]>;
};

/** Where ClearedLevels keeps its records. */
export type ClearedLevelStore = {
  /** Keeps the first time a level was cleared. */
  insert(learnerId: LearnerId, level: JlptLevel, at: Date, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, tx?: DbOrTx): Promise<ClearedLevel[]>;
};

export const createClearedLevelsOver = (store: ClearedLevelStore): ClearedLevels => ({
  async check(learnerId, level, levelGrammarPointIds, knownIds, at, tx) {
    if ((await store.read(learnerId, tx)).some((c) => c.level === level)) return true;
    if (!isLevelCleared(levelGrammarPointIds, knownIds)) return false;
    await store.insert(learnerId, level, at, tx);
    return true;
  },
  levels: (learnerId, tx) => store.read(learnerId, tx),
});
