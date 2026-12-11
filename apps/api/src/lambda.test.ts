import { describe, expect, it, vi } from "vitest";

vi.stubEnv("DATABASE_URL", "postgres://nobody@127.0.0.1:1/none");
vi.stubEnv("AUTH_SECRET", "lambda-test-secret-0123456789abcdef");
vi.stubEnv("APP_URL", "https://mojibun.example");

const urlEvent = (rawPath: string) => ({
  version: "2.0",
  routeKey: "$default",
  rawPath,
  rawQueryString: "",
  headers: { host: "abc123.lambda-url.eu-central-1.on.aws" },
  requestContext: { http: { method: "GET", path: rawPath, sourceIp: "203.0.113.9" }, domainName: "abc123.lambda-url.eu-central-1.on.aws" },
  isBase64Encoded: false,
});

describe("lambda handler", () => {
  it("answers a function URL event", async () => {
    const { handler } = await import("./lambda.ts");
    const result = await handler(urlEvent("/api/health") as never, {} as never);
    expect(result).toMatchObject({ statusCode: 200, body: JSON.stringify({ ok: true }) });
  });

  it("answers 400 to an event that is not a function URL event", async () => {
    const { handler } = await import("./lambda.ts");
    for (const bad of [{ ...urlEvent("/api/health"), extra: 1 }, { ...urlEvent("/api/health"), version: "1.0" }, "nope", null]) {
      const result = await handler(bad as never, {} as never);
      expect(result).toMatchObject({ statusCode: 400 });
      expect(JSON.parse((result as { body: string }).body)).toHaveProperty("message");
    }
  });
});
