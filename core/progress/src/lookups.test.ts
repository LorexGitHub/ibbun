import { describe } from "vitest";
import { useProgressDb } from "./tests/db.testing.ts";
import { createFakeLookups } from "./fake-lookups.ts";
import { createLookups } from "./lookups-postgres.ts";
import { lookupsContract } from "./tests/lookups.contract.ts";

describe("Lookups, real", () => {
  const pg = useProgressDb();
  lookupsContract(async () => createLookups(pg.db));
});

describe("Lookups, fake", () => {
  lookupsContract(async () => createFakeLookups());
});
