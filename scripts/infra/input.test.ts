import { describe, expect, it } from "vitest";
import { databaseUrl, parseBuildTarget, parseWebOutputs } from "./input.ts";

const output = (value: unknown) => ({ sensitive: false, type: "string", value });
const outputs = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ web_bucket: output("ibbun-web"), distribution_id: output("E2ABCDEFGHIJK"), url: output("https://d1.example.net"), other: output(1), ...over });

describe("parseBuildTarget", () => {
  it("takes exactly one known target", () => {
    expect(parseBuildTarget(["api"], ["api", "worker"])).toBe("api");
  });

  it.each([[[]], [["toString"]], [["api", "worker"]], [["API"]], [[" api"]], [[""]]])("rejects %j", (argv) => {
    expect(() => parseBuildTarget(argv, ["api", "worker"])).toThrow(/usage/);
  });
});

describe("parseWebOutputs", () => {
  it("reads the bucket, distribution and url", () => {
    expect(parseWebOutputs(outputs())).toEqual({ bucket: "ibbun-web", distributionId: "E2ABCDEFGHIJK", url: "https://d1.example.net" });
  });

  it.each([
    ["an empty bucket", { web_bucket: output("") }],
    ["a bucket with a space", { web_bucket: output("a b") }],
    ["a bucket that is not a string", { web_bucket: output(7) }],
    ["a missing distribution", { distribution_id: undefined }],
    ["an empty distribution", { distribution_id: output("") }],
    ["a lower-case distribution", { distribution_id: output("e2abcdefghijk") }],
    ["a plain http url", { url: output("http://d1.example.net") }],
    ["an unknown key on an output", { web_bucket: { ...output("ibbun-web"), extra: 1 } }],
  ])("rejects %s", (_name, over) => {
    expect(() => parseWebOutputs(outputs(over))).toThrow(/web_bucket, distribution_id or url/);
  });

  it.each(["", "not json", "[]", "null"])("rejects %j", (json) => {
    expect(() => parseWebOutputs(json)).toThrow();
  });
});

describe("databaseUrl", () => {
  it("uses a placeholder only when DATABASE_URL is absent", () => {
    expect(databaseUrl({})).toMatch(/^postgres:\/\//);
  });

  it("keeps a postgres url", () => {
    expect(databaseUrl({ DATABASE_URL: "postgres://u:p@db:5432/x" })).toBe("postgres://u:p@db:5432/x");
  });

  it.each(["", " ", "postgres://u:p@db:5432/x ", "mysql://u:p@db/x", "db"])("rejects %j", (value) => {
    expect(() => databaseUrl({ DATABASE_URL: value })).toThrow(/DATABASE_URL/);
  });
});
