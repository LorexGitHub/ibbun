import type { DbOrTx } from "@ibbun/db";
import type { JlptLevel, LearnerId, StudyItemId } from "@ibbun/shared";
import { Instant, parseStrict } from "./parse.ts";

export const isLevelCleared = (levelGrammarPointIds: readonly StudyItemId[], knownIds: readonly StudyItemId[]): boolean => {
  const known = new Set(knownIds);
  return levelGrammarPointIds.length > 0 && levelGrammarPointIds.every((id) => known.has(id));
};

export type ClearedLevel = { level: JlptLevel; at: string };

export type ClearedLevels = {
    check(
    learnerId: LearnerId,
    level: JlptLevel,
    levelGrammarPointIds: readonly StudyItemId[],
    knownIds: readonly StudyItemId[],
    at: Date,
    tx?: DbOrTx,
  ): Promise<boolean>;
    levels(learnerId: LearnerId, tx?: DbOrTx): Promise<ClearedLevel[]>;
};

export type ClearedLevelStore = {
    insert(learnerId: LearnerId, level: JlptLevel, at: Date, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, tx?: DbOrTx): Promise<ClearedLevel[]>;
};

export const createClearedLevelsOver = (store: ClearedLevelStore): ClearedLevels => ({
  async check(learnerId, level, levelGrammarPointIds, knownIds, at, tx) {
    const when = parseStrict(Instant, at, "at");
    if ((await store.read(learnerId, tx)).some((c) => c.level === level)) return true;
    if (!isLevelCleared(levelGrammarPointIds, knownIds)) return false;
    await store.insert(learnerId, level, when, tx);
    return true;
  },
  levels: (learnerId, tx) => store.read(learnerId, tx),
});
