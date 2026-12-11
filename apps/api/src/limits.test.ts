import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { jsonBodiesOnly, MAX_BODY_BYTES, sizeLimit } from "./limits.ts";

const app = new Hono().use("*", sizeLimit, jsonBodiesOnly).all("*", (c) => c.json({ ok: true }));
const post = (body: string, contentType?: string) =>
  app.request("/x", { method: "POST", body, headers: contentType ? { "content-type": contentType } : {} });

describe("request limits", () => {
  it("accepts a JSON body", async () => {
    expect((await post("{}", "application/json")).status).toBe(200);
    expect((await post("{}", "application/json; charset=utf-8")).status).toBe(200);
  });

  it("answers 415 to a body that is not JSON", async () => {
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "application/jsonp", "application/json; charset=latin1", undefined]) {
      const response = await post("{}", type);
      expect(response.status).toBe(415);
      expect(await response.json()).toEqual({ message: "Content-Type must be application/json" });
    }
  });

  it("answers 413 to a body over the limit", async () => {
    const response = await post(`"${"a".repeat(MAX_BODY_BYTES)}"`, "application/json");
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ message: `Request body is larger than ${MAX_BODY_BYTES} bytes` });
  });

  it("lets a body of exactly the limit through", async () => {
    expect((await post("a".repeat(MAX_BODY_BYTES), "application/json")).status).toBe(200);
  });

  it("does not ask GET or a bodiless POST for a content type", async () => {
    expect((await app.request("/x")).status).toBe(200);
    expect((await app.request("/x", { method: "POST" })).status).toBe(200);
  });

  it("checks PUT, PATCH and DELETE bodies too", async () => {
    for (const method of ["PUT", "PATCH", "DELETE"]) {
      expect((await app.request("/x", { method, body: "x", headers: { "content-type": "text/plain" } })).status).toBe(415);
    }
  });
});
