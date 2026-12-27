import type { DbOrTx } from "@ibbun/db";
import type { Clock } from "../authoring/authoring.ts";
import { postgresStore, type Transact } from "../authoring/store.ts";
import { levels, type Levels } from "./levels.ts";

export { currentLevel, hardest, PROCESS, VERSION } from "./levels.ts";
export type { Changed, Levels, RebuildResult } from "./levels.ts";
export { showsFurigana, type FuriganaSetting, type FuriganaWord } from "./furigana.ts";
export * from "./schema.ts";

export const createLevels = (db: DbOrTx, clock?: Clock, transact?: Transact): Levels => levels(postgresStore(db, transact), clock);
