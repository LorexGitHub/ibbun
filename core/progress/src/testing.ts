import { resolve } from "node:path";
import { collectMigrations, migrate, type Db } from "@ibbun/db";

export { createFakeClearedLevels } from "./fake-cleared-levels.ts";
export { createFakeComprehensionMarks } from "./fake-comprehension-marks.ts";
export { createFakeLearnBatches } from "./fake-learn-batches.ts";
export { createFakeLookups } from "./fake-lookups.ts";
export { createFakeProgress } from "./fake-progress.ts";
export { createFakeTexts } from "./fake-texts.ts";

export const migrateProgress = async (db: Db) => {
  await migrate(db.$client, await collectMigrations([resolve(import.meta.dirname, "..")]));
};
