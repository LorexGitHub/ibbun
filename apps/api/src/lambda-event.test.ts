import { describe, expect, it } from "vitest";
import { FunctionUrlEvent, toHonoEvent } from "./lambda-event.ts";

const event = {
  version: "2.0",
  routeKey: "$default",
  rawPath: "/api/health",
  rawQueryString: "",
  headers: { host: "abc.lambda-url.eu-north-1.on.aws" },
  requestContext: { domainName: "abc.lambda-url.eu-north-1.on.aws", http: { method: "GET", path: "/api/health", sourceIp: "203.0.113.9" } },
  isBase64Encoded: false,
};

describe("FunctionUrlEvent", () => {
  it("accepts a function URL event", () => {
    expect(FunctionUrlEvent.safeParse(event).success).toBe(true);
  });

  it.each([
    ["an unknown top-level key", { ...event, extra: 1 }],
    ["another payload version", { ...event, version: "1.0" }],
    ["a path without a leading slash", { ...event, rawPath: "api" }],
    ["an unknown method", { ...event, requestContext: { ...event.requestContext, http: { ...event.requestContext.http, method: "TRACE" } } }],
    ["an unknown requestContext key", { ...event, requestContext: { ...event.requestContext, extra: 1 } }],
    ["a missing isBase64Encoded", { ...event, isBase64Encoded: undefined }],
    ["a body over 2 MiB", { ...event, body: "a".repeat(2 * 1024 * 1024 + 1) }],
    ["non-string headers", { ...event, headers: { host: 1 } }],
    ["a string instead of an object", "event"],
  ])("rejects %s", (_name, bad) => {
    expect(FunctionUrlEvent.safeParse(bad).success).toBe(false);
  });
});

describe("toHonoEvent", () => {
  it("passes the fields the app reads and a null body for a request without one", () => {
    const converted = toHonoEvent(FunctionUrlEvent.parse(event));
    expect(converted).toMatchObject({ rawPath: "/api/health", body: null, requestContext: { domainName: event.requestContext.domainName, http: { method: "GET" } } });
  });
});
