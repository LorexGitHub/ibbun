import { GetParametersByPathCommand } from "@aws-sdk/client-ssm";
import { describe, expect, it } from "vitest";
import { ssmParameters, withSecrets, type ReadParameters } from "./secrets.ts";

const store: ReadParameters = async (path) => [{ name: `${path}/ANTHROPIC_API_KEY`, value: "sk-test" }];

describe("secrets from SSM", () => {
  it("adds every parameter under SSM_PARAMETER_PATH, named by its last segment, over the environment", async () => {
    const env = await withSecrets({ SSM_PARAMETER_PATH: "/ibbun/prod", ANTHROPIC_API_KEY: "stale", DATABASE_URL: "postgres://x" }, store);
    expect(env).toEqual({ SSM_PARAMETER_PATH: "/ibbun/prod", ANTHROPIC_API_KEY: "sk-test", DATABASE_URL: "postgres://x" });
  });

  it("leaves the environment alone and asks SSM nothing without a path", async () => {
    const env = { ANTHROPIC_API_KEY: "local" };
    expect(await withSecrets(env, () => Promise.reject(new Error("asked SSM")))).toBe(env);
  });

  it("reads every page of the path, decrypted", async () => {
    const sent: unknown[] = [];
    const pages = [
      { Parameters: [{ Name: "/p/A", Value: "1" }], NextToken: "t1" },
      { Parameters: [{ Name: "/p/B", Value: "2" }] },
    ];
    const read = ssmParameters({
      send: async (command: GetParametersByPathCommand) => {
        sent.push(command.input);
        return pages.shift()!;
      },
    } as never);
    expect(await read("/p")).toEqual([
      { name: "/p/A", value: "1" },
      { name: "/p/B", value: "2" },
    ]);
    expect(sent).toEqual([
      { Path: "/p", WithDecryption: true, NextToken: undefined },
      { Path: "/p", WithDecryption: true, NextToken: "t1" },
    ]);
  });

  it("reads an empty path as no parameters", async () => {
    expect(await ssmParameters({ send: async () => ({}) } as never)("/empty")).toEqual([]);
  });
});

describe("strict secrets", () => {
  it.each(["", "ibbun/prod"])("rejects the SSM_PARAMETER_PATH %j", async (path) => {
    await expect(withSecrets({ SSM_PARAMETER_PATH: path }, store)).rejects.toThrow("invalid SSM_PARAMETER_PATH");
  });

  it("rejects a parameter whose last segment is not an environment variable name", async () => {
    const read: ReadParameters = async (path) => [{ name: `${path}/anthropic-key`, value: "x" }];
    await expect(withSecrets({ SSM_PARAMETER_PATH: "/p" }, read)).rejects.toThrow("does not end in an environment variable name");
  });

  it.each([
    ["without a Name", { Value: "1" }],
    ["without a Value", { Name: "/p/A" }],
    ["with an empty Value", { Name: "/p/A", Value: "" }],
  ])("rejects an SSM parameter %s", async (_name, parameter) => {
    const read = ssmParameters({ send: async () => ({ Parameters: [parameter] }) } as never);
    await expect(read("/p")).rejects.toThrow("invalid SSM parameter");
  });
});
