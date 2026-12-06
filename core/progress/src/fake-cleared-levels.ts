import { JLPT_LEVELS } from "@ibbun/shared";
import { createClearedLevelsOver, type ClearedLevels } from "./cleared-levels.ts";

/** An in-memory ClearedLevels that passes the same contract as the real one. */
export const createFakeClearedLevels = (): ClearedLevels => {
  const cleared = new Map<string, string>();
  return createClearedLevelsOver({
    async insert(learnerId, level, at) {
      const key = `${learnerId}:${level}`;
      if (!cleared.has(key)) cleared.set(key, at.toISOString());
    },
    async read(learnerId) {
      return JLPT_LEVELS.flatMap((level) => {
        const at = cleared.get(`${learnerId}:${level}`);
        return at ? [{ level, at }] : [];
      });
    },
  });
};
