import { describe, expect, it } from "vitest";
import { createAppRole } from "./app-role.ts";

const statementsFor = async (existing: string[], dialect: "postgres" | "dsql") => {
  const statements: string[] = [];
  const run = async (text: string) => {
    if (!text.startsWith("SELECT")) statements.push(text);
    return { rows: existing.filter((role) => text.includes(`'${role}'`)) };
  };
  await createAppRole(run, async (text) => void statements.push(text), dialect);
  return statements;
};

describe("createAppRole", () => {
  it("gives the role a password on a plain Postgres", async () => {
    expect(await statementsFor([], "postgres")).toEqual(["CREATE ROLE ibbun_app WITH LOGIN PASSWORD 'ibbun_app'"]);
  });

  it("gives it none on DSQL", async () => {
    expect(await statementsFor([], "dsql")).toEqual(["CREATE ROLE ibbun_app WITH LOGIN"]);
  });

  it("lets it sign in with IAM on Aurora, also when an earlier run stopped after creating it", async () => {
    expect(await statementsFor(["rds_iam"], "postgres")).toEqual(["CREATE ROLE ibbun_app WITH LOGIN", "GRANT rds_iam TO ibbun_app"]);
    expect(await statementsFor(["rds_iam", "ibbun_app"], "postgres")).toEqual(["GRANT rds_iam TO ibbun_app"]);
  });

  it("leaves a role that another database made", async () => {
    expect(await statementsFor(["ibbun_app"], "postgres")).toEqual([]);
  });
});
