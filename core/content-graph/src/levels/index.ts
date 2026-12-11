import type { DbOrTx } from "@ibbun/db";
import type { Clock } from "../authoring/authoring.ts";
import { postgresStore } from "../authoring/store.ts";
import { levels, type Levels } from "./levels.ts";

export { currentLevel, derivedLevel, hardest, PROCESS, VERSION } from "./levels.ts";
export type { Changed, Levels, RebuildResult } from "./levels.ts";
export { showsFurigana, type FuriganaSetting, type FuriganaWord } from "./furigana.ts";
export * from "./schema.ts";

export const createLevels = (db: DbOrTx, clock?: Clock): Levels => levels(postgresStore(db), clock);
