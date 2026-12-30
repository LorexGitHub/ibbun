import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@aws-sdk/client-ssm", () => ({
  GetParametersByPathCommand: class {},
  SSMClient: class {
    async send() {
      return {
        Parameters: [
          { Name: "/ibbun-test/app/AUTH_SECRET", Value: "lambda-test-secret-0123456789abcdef" },
          { Name: "/ibbun-test/app/APP_URL", Value: "https://ibbun.example" },
        ],
      };
    }
  },
}));
vi.stubEnv("DATABASE_URL", "postgres://nobody@127.0.0.1:1/none");
vi.stubEnv("SSM_PARAMETER_PATH", "/ibbun-test/app");
vi.stubEnv("AUTH_SECRET", undefined);
vi.stubEnv("APP_URL", undefined);

const event = (path: string) => ({
  version: "2.0",
  rawPath: path,
  rawQueryString: "",
  headers: { host: "abc123.lambda-url.eu-north-1.on.aws" },
  routeKey: "$default",
  requestContext: {
    accountId: "anonymous",
    apiId: "abc123",
    domainName: "abc123.lambda-url.eu-north-1.on.aws",
    domainPrefix: "abc123",
    http: { method: "GET", path, protocol: "HTTP/1.1", sourceIp: "203.0.113.9", userAgent: "vitest" },
    requestId: "r1",
    routeKey: "$default",
    stage: "$default",
    time: "11/Dec/2026:12:00:00 +0000",
    timeEpoch: 1796990400000,
  },
  isBase64Encoded: false,
});

describe("lambda handler with its secrets in SSM", () => {
  let handler: typeof import("./lambda.ts").handler;
  beforeAll(async () => {
    ({ handler } = await import("./lambda.ts"));
  }, 240_000);

  it("gives a slice that reads its own settings the secrets too", async () => {
    expect(await handler(event("/api/reading/episodes"), {} as never)).toMatchObject({ statusCode: 401 });
  });
});
