import { describe, expect, it } from "vitest";
import { createApi } from "./api.ts";

describe("createApi", () => {
  it("refuses to start with a database URL that is not postgres", async () => {
    const config = { databaseUrl: "https://db.example", appUrl: "https://m.example", port: undefined, showcase: false };
    await expect(createApi(config, { AUTH_SECRET: "k".repeat(32), APP_URL: "https://m.example" })).rejects.toThrow();
  });
});
