import { describe, expect, it } from "vitest";
import { createAppRole } from "./app-role.ts";

const ARN = "arn:aws:iam::123456789012:role/ibbun-showcase-api";

const statementsFor = async (existing: string[], dialect: "postgres" | "dsql", iamRole?: string) => {
  const statements: string[] = [];
  const run = async (text: string) => {
    if (!text.startsWith("SELECT")) statements.push(text);
    return { rows: existing.filter((role) => text.includes(`'${role}'`)) };
  };
  await createAppRole(run, async (text) => void statements.push(text), dialect, iamRole);
  return statements;
};

describe("createAppRole", () => {
  it("gives the role a password on a plain Postgres", async () => {
    expect(await statementsFor([], "postgres")).toEqual(["CREATE ROLE ibbun_app WITH LOGIN PASSWORD 'ibbun_app'"]);
  });

  it("gives it none on DSQL", async () => {
    expect(await statementsFor([], "dsql")).toEqual(["CREATE ROLE ibbun_app WITH LOGIN"]);
  });

  it("lets the named IAM role sign in as it on DSQL, also when an earlier run stopped after creating it", async () => {
    const grant = `AWS IAM GRANT ibbun_app TO '${ARN}'`;
    expect(await statementsFor([], "dsql", ARN)).toEqual(["CREATE ROLE ibbun_app WITH LOGIN", grant]);
    expect(await statementsFor(["ibbun_app"], "dsql", ARN)).toEqual([grant]);
  });

  it("maps no IAM role on a plain Postgres", async () => {
    expect(await statementsFor(["ibbun_app"], "postgres", ARN)).toEqual([]);
  });

  it("leaves a role that another database made", async () => {
    expect(await statementsFor(["ibbun_app"], "postgres")).toEqual([]);
  });
});
