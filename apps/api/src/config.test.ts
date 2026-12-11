import { describe, expect, it } from "vitest";
import { parseApiConfig } from "./config.ts";

const valid = { DATABASE_URL: "postgres://u:p@db.example:5432/ibbun", APP_URL: "https://mojibun.example" };

describe("parseApiConfig", () => {
  it("reads the required variables and ignores the rest of the environment", () => {
    expect(parseApiConfig({ ...valid, PATH: "/bin", AUTH_SECRET: "x" })).toEqual({
      databaseUrl: valid.DATABASE_URL,
      appUrl: valid.APP_URL,
      port: undefined,
      showcase: false,
    });
  });

  it("reads the port and showcase switch", () => {
    expect(parseApiConfig({ ...valid, API_PORT: "8080", SHOWCASE: "1" })).toMatchObject({ port: 8080, showcase: true });
  });

  it.each([
    ["a missing DATABASE_URL", { APP_URL: valid.APP_URL }],
    ["a missing APP_URL", { DATABASE_URL: valid.DATABASE_URL }],
    ["an empty DATABASE_URL", { ...valid, DATABASE_URL: "" }],
    ["a DATABASE_URL that is not postgres", { ...valid, DATABASE_URL: "https://db.example" }],
    ["an APP_URL that is not a URL", { ...valid, APP_URL: "mojibun.example" }],
    ["an overlong APP_URL", { ...valid, APP_URL: `https://m.example/${"a".repeat(2100)}` }],
    ["a non-numeric port", { ...valid, API_PORT: "80x" }],
    ["a port of zero", { ...valid, API_PORT: "0" }],
    ["a port above 65535", { ...valid, API_PORT: "65536" }],
    ["an empty port", { ...valid, API_PORT: "" }],
    ["a SHOWCASE that is neither 0 nor 1", { ...valid, SHOWCASE: "true" }],
  ])("stops on %s", (_name, env) => {
    expect(() => parseApiConfig(env)).toThrow("Invalid API environment");
  });
});
