import { afterEach, describe, expect, it, vi } from "vitest";
import { liveGraph } from "./credits-server.ts";

afterEach(() => vi.unstubAllEnvs());

describe("the live graph", () => {
  it.each(["", "  ", "not a url", "http://example.com/db", " postgres://u:p@localhost:1/none"])("refuses to start with DATABASE_URL %j", (value) => {
    vi.stubEnv("DATABASE_URL", value);
    expect(() => liveGraph()).toThrow(/DATABASE_URL is not a postgres URL/);
  });

  it("refuses to start without DATABASE_URL", () => {
    vi.stubEnv("DATABASE_URL", undefined);
    expect(() => liveGraph()).toThrow(/DATABASE_URL is not a postgres URL/);
  });

  it("is created once and reused", () => {
    vi.stubEnv("DATABASE_URL", "postgres://u:p@localhost:1/none");
    expect(liveGraph()).toBe(liveGraph());
  });
});
