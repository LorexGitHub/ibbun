import { describe, expect, it } from "vitest";
import { alreadyApplied, forDialect, indexName, refusal, splitStatements } from "./statements.ts";

const one = (sql: string) => splitStatements(sql)[0]!;

describe("splitStatements", () => {
  it("splits at semicolons outside strings, identifiers, comments and function bodies", () => {
    const body = "CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RAISE EXCEPTION 'no';\nEND $$";
    const tagged = "CREATE FUNCTION g() RETURNS int LANGUAGE sql AS $body$ SELECT 1; $body$";
    const sql = `-- a; b\n/* c; d */ INSERT INTO t VALUES ('it''s; fine', "odd;name");\n${body};${tagged};;\n -- done`;
    expect(splitStatements(sql).map((s) => s.text)).toEqual([`INSERT INTO t VALUES ('it''s; fine', "odd;name")`, body, tagged]);
  });

  it.each([
    ["INSERT INTO t VALUES (1)", true],
    ["update t set n = 1", true],
    ["DELETE FROM t", true],
    ["WITH a AS (SELECT 1) INSERT INTO t SELECT * FROM a", true],
    ["CREATE TABLE t (id int)", false],
    ["DROP TABLE t", false],
  ])("knows whether %s changes data", (sql, changesData) => {
    expect(one(sql).changesData).toBe(changesData);
  });
});

describe("refusal", () => {
  it.each([
    ["BEGIN", /transactions/],
    ["COMMIT", /transactions/],
    ["DO $$ BEGIN END $$", /DO block/],
    ["TRUNCATE t", /TRUNCATE/],
    ["CREATE TEMPORARY TABLE t (id int)", /temporary/],
    ["CREATE TEMP TABLE t (id int)", /temporary/],
    ["CREATE TABLE t (tags text[] NOT NULL)", /array/],
    ["CREATE TABLE t (tags text ARRAY)", /array/],
    ["ALTER TABLE t ADD COLUMN tags integer [3]", /array/],
    ["CREATE TABLE t (id serial PRIMARY KEY)", /serial/],
    ["CREATE TABLE t (id bigserial PRIMARY KEY)", /serial/],
    ["CREATE TABLE t (seq bigint GENERATED ALWAYS AS IDENTITY)", /CACHE/],
    ["ALTER TABLE t ADD COLUMN n int NOT NULL", /name and a type/],
    ["ALTER TABLE t ADD n int DEFAULT 3", /name and a type/],
    ["ALTER TABLE t ADD CONSTRAINT c CHECK (n > 0)", /NOT VALID/],
    ["ALTER TABLE t ALTER COLUMN n TYPE bigint", /type/],
    ["ALTER TABLE t ALTER n SET NOT NULL", /NOT NULL/],
    ["CREATE INDEX ASYNC i ON t (n)", /plain CREATE INDEX/],
    ["CREATE UNIQUE INDEX CONCURRENTLY i ON t (n)", /plain CREATE INDEX/],
    ["CREATE INDEX ON t (n)", /name the index/],
    ["CREATE INDEX i ON t USING gin (n)", /method/],
    ["CREATE INDEX i ON t (n text_pattern_ops)", /operator class/],
    ["CREATE INDEX i ON t (n DESC)", /sort direction/],
  ])("refuses %s", (sql, reason) => {
    expect(refusal(one(sql))).toMatch(reason);
  });

  it.each([
    "CREATE TABLE t (note text DEFAULT 'text[] serial', kind text CHECK (kind = ANY (ARRAY['a', 'b'])))",
    "CREATE TABLE t (seq bigint GENERATED ALWAYS AS IDENTITY (CACHE 1) UNIQUE)",
    "CREATE VIEW v AS SELECT '{}'::uuid[] AS ids",
    "INSERT INTO t SELECT unnest('{a}'::text[])",
    "ALTER TABLE t ADD COLUMN n int",
    "ALTER TABLE t ADD  CONSTRAINT c CHECK (n IS NOT NULL) NOT VALID",
    "ALTER TABLE t ADD CONSTRAINT c UNIQUE USING INDEX i",
    "ALTER TABLE t VALIDATE CONSTRAINT c",
    "ALTER TABLE t ALTER COLUMN n DROP NOT NULL",
    "CREATE UNIQUE INDEX i ON t (n) WHERE n > 1",
  ])("lets %s through", (sql) => {
    expect(refusal(one(sql))).toBeUndefined();
  });
});

describe("forDialect", () => {
  const truncate = "CREATE TRIGGER t BEFORE TRUNCATE ON r FOR EACH STATEMENT EXECUTE FUNCTION f()";

  it.each([
    ["CREATE INDEX i ON t (n)", "CREATE INDEX ASYNC i ON t (n)"],
    ["CREATE UNIQUE INDEX i ON t (n)", "CREATE UNIQUE INDEX ASYNC i ON t (n)"],
    ["ALTER TABLE t VALIDATE CONSTRAINT c", "ALTER TABLE ASYNC t VALIDATE CONSTRAINT c"],
    ["ALTER TABLE t DROP COLUMN n", "ALTER TABLE t DROP COLUMN n"],
    ["CREATE TRIGGER t BEFORE DELETE ON r FOR EACH ROW EXECUTE FUNCTION f()", "CREATE TRIGGER t BEFORE DELETE ON r FOR EACH ROW EXECUTE FUNCTION f()"],
    [truncate, null],
  ])("writes %s for DSQL", (sql, expected) => {
    expect(forDialect(one(sql), "dsql")).toBe(expected);
    expect(forDialect(one(sql), "postgres")).toBe(sql);
  });
});

describe("alreadyApplied", () => {
  it.each([
    ["CREATE TABLE t (id int)", "42P07", true],
    ["CREATE VIEW v AS SELECT * FROM missing", "42P01", false],
    ["ALTER TABLE t ADD COLUMN n int", "42701", true],
    ["DROP TABLE t", "42P01", true],
    ["DROP TABLE t", "42P07", false],
    ["ALTER TABLE t RENAME COLUMN a TO b", "42703", true],
    ["CREATE TABLE t (id int)", "", false],
  ])("reads the refusal of %s with %s as already applied: %s", (sql, code, expected) => {
    expect(alreadyApplied(one(sql), code)).toBe(expected);
  });
});

describe("indexName", () => {
  it.each([
    ["CREATE INDEX plain ON t (n)", "plain"],
    ["CREATE UNIQUE INDEX IF NOT EXISTS \"Quoted\" ON t (n)", "\"Quoted\""],
    ["CREATE TABLE t (id int)", undefined],
  ])("reads the name in %s", (sql, name) => {
    expect(indexName(one(sql))).toBe(name);
  });
});
