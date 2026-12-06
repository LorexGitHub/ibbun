import { describe } from "vitest";
import { useProgressDb } from "./tests/db.testing.ts";
import { createClearedLevels } from "./cleared-levels-postgres.ts";
import { createFakeClearedLevels } from "./fake-cleared-levels.ts";
import { clearedLevelsContract } from "./tests/cleared-levels.contract.ts";

describe("ClearedLevels, real", () => {
  const pg = useProgressDb();
  clearedLevelsContract(async () => createClearedLevels(pg.db));
});

describe("ClearedLevels, fake", () => {
  clearedLevelsContract(async () => createFakeClearedLevels());
});
