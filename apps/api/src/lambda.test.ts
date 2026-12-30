import { beforeAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("DATABASE_URL", "postgres://nobody@127.0.0.1:1/none");
vi.stubEnv("AUTH_SECRET", "lambda-test-secret-0123456789abcdef");
vi.stubEnv("APP_URL", "https://ibbun.example");
vi.stubEnv("SSM_PARAMETER_PATH", undefined);

const context = {
  accountId: "anonymous",
  apiId: "abc123",
  authentication: null,
  domainName: "abc123.lambda-url.eu-central-1.on.aws",
  domainPrefix: "abc123",
  http: { method: "GET", path: "/", protocol: "HTTP/1.1", sourceIp: "203.0.113.9", userAgent: "vitest" },
  requestId: "r1",
  routeKey: "$default",
  stage: "$default",
  time: "11/Dec/2026:12:00:00 +0000",
  timeEpoch: 1796990400000,
};

const urlEvent = (rawPath: string, extra: Record<string, unknown> = {}) => ({
  version: "2.0",
  rawPath,
  rawQueryString: "",
  headers: { host: "abc123.lambda-url.eu-central-1.on.aws" },
  routeKey: "$default",
  requestContext: { ...context, http: { ...context.http, path: rawPath } },
  isBase64Encoded: false,
  ...extra,
});

describe("lambda handler", () => {
  let handler: typeof import("./lambda.ts").handler;
  beforeAll(async () => {
    ({ handler } = await import("./lambda.ts"));
  }, 240_000);

  it("answers a function URL event", async () => {
    const result = await handler(urlEvent("/api/health"), {} as never);
    expect(result).toMatchObject({ statusCode: 200, body: JSON.stringify({ ok: true }) });
  });

  it("answers an event signed by CloudFront, which has no authentication field", async () => {
    const { authentication: _absent, ...signed } = context;
    const requestContext = { ...signed, authorizer: { iam: {} }, http: { ...context.http, path: "/api/health" } };
    const result = await handler(urlEvent("/api/health", { requestContext }), {} as never);
    expect(result).toMatchObject({ statusCode: 200, body: JSON.stringify({ ok: true }) });
  });

  it.each([
    ["an unknown key", urlEvent("/api/health", { extra: 1 })],
    ["a version other than 2.0", urlEvent("/api/health", { version: "1.0" })],
    ["a raw path without a leading slash", urlEvent("api/health")],
    ["a method outside the HTTP set", urlEvent("/api/health", { requestContext: { http: { method: "BREW", path: "/", sourceIp: "1.1.1.1" }, domainName: "x" } })],
    ["a non-boolean base64 flag", urlEvent("/api/health", { isBase64Encoded: "false" })],
    ["a string instead of an event", "GET /api/health"],
    ["null", null],
  ])("answers 400 to %s", async (_name, event) => {
    const result = await handler(event, {} as never);
    expect(result).toMatchObject({ statusCode: 400 });
    expect(Object.keys(JSON.parse(result.body))).toEqual(["message"]);
  });
});
