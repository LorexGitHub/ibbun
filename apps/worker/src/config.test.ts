import { describe, expect, it } from "vitest";
import { parseConfig } from "./config.ts";

const ok = { DATABASE_URL: "postgres://u:p@host:5432/db" };

describe("worker config", () => {
  it("accepts a postgres URL and an optional SSM path", () => {
    expect(parseConfig({ ...ok, SSM_PARAMETER_PATH: "/ibbun/prod" })).toEqual({ ...ok, SSM_PARAMETER_PATH: "/ibbun/prod" });
  });

  it.each([
    ["a missing DATABASE_URL", {}],
    ["an empty DATABASE_URL", { DATABASE_URL: "" }],
    ["a whitespace-only DATABASE_URL", { DATABASE_URL: "   " }],
    ["a DATABASE_URL that is not postgres", { DATABASE_URL: "mysql://x/y" }],
    ["an over-long DATABASE_URL", { DATABASE_URL: `postgres://${"a".repeat(2100)}` }],
    ["an empty SSM_PARAMETER_PATH", { ...ok, SSM_PARAMETER_PATH: "" }],
    ["a relative SSM_PARAMETER_PATH", { ...ok, SSM_PARAMETER_PATH: "ibbun/prod" }],
  ])("rejects %s", (_name, env) => {
    expect(() => parseConfig(env)).toThrow("invalid worker environment");
  });
});
