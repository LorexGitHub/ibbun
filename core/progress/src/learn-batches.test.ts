import { describe } from "vitest";
import { createFakeLearnBatches } from "./fake-learn-batches.ts";
import { createLearnBatches } from "./learn-batches-postgres.ts";
import { useProgressDb } from "./tests/db.testing.ts";
import { learnBatchesContract } from "./tests/learn-batches.contract.ts";

describe("Learn batches, real", () => {
  const pg = useProgressDb();
  learnBatchesContract(async () => createLearnBatches(pg.db));
});

describe("Learn batches, fake", () => {
  learnBatchesContract(async () => createFakeLearnBatches());
});
