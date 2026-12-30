import { describe, expect, it } from "vitest";
import { parseApiConfig } from "./config.ts";

const valid = { DATABASE_URL: "postgres://u:p@localhost:5432/db", APP_URL: "https://m.example" };

describe("parseApiConfig", () => {
  it("reads the database, the app URL, the port and showcase", () => {
    expect(parseApiConfig({ ...valid, API_PORT: "3001", SHOWCASE: "1", AUTH_SECRET: "ignored" })).toEqual({
      databaseUrl: valid.DATABASE_URL,
      appUrl: valid.APP_URL,
      port: 3001,
      showcase: true,
    });
  });

  it("leaves the port and showcase off when they are not set", () => {
    expect(parseApiConfig(valid)).toEqual({ databaseUrl: valid.DATABASE_URL, appUrl: valid.APP_URL, port: undefined, showcase: false });
  });

  it.each([
    ["no database", { APP_URL: valid.APP_URL }, "DATABASE_URL"],
    ["an empty database URL", { ...valid, DATABASE_URL: "" }, "DATABASE_URL"],
    ["a database URL with another protocol", { ...valid, DATABASE_URL: "http://localhost/db" }, "DATABASE_URL"],
    ["no app URL", { DATABASE_URL: valid.DATABASE_URL }, "APP_URL"],
    ["a port with a suffix", { ...valid, API_PORT: "3000abc" }, "API_PORT"],
    ["a port of zero", { ...valid, API_PORT: "0" }, "API_PORT"],
    ["a port above 65535", { ...valid, API_PORT: "65536" }, "API_PORT"],
    ["a showcase flag that is not 0 or 1", { ...valid, SHOWCASE: "true" }, "SHOWCASE"],
    ["a stories switch that is not 0 or 1", { ...valid, SHOWCASE_STORIES: "yes" }, "SHOWCASE_STORIES"],
  ])("stops the process on %s", (_name, env, key) => {
    expect(() => parseApiConfig(env)).toThrow(key);
  });
});
