import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import type { ServerContext } from "@ibbun/slice";
import { createApp } from "./app.ts";
import { MAX_BODY_BYTES } from "./limits.ts";

const ctx = {} as ServerContext;

describe("api app", () => {
  it("answers the health check", async () => {
    const app = await createApp([], ctx);
    expect(await (await app.request("/api/health")).json()).toEqual({ ok: true });
  });

  it("hands everything under /api/auth to the auth handler, whatever the method", async () => {
    const seen: string[] = [];
    const app = await createApp([], ctx, {
      authHandler: async (request) => {
        seen.push(`${request.method} ${new URL(request.url).pathname}`);
        return Response.json({ handled: true });
      },
    });
    for (const method of ["GET", "POST", "PUT"]) await app.request("/api/auth/preferences", { method });
    expect(seen).toEqual(["GET /api/auth/preferences", "POST /api/auth/preferences", "PUT /api/auth/preferences"]);
  });

  it("has no /api/auth without a handler", async () => {
    expect((await (await createApp([], ctx)).request("/api/auth/get-session")).status).toBe(404);
  });

  it("leaves out the Supervisor slices in showcase mode only, and keeps Credits", async () => {
    const slices = ["credits", "import", "learn"].map((name) => ({ name, server: async () => ({ api: new Hono().get("/", (c) => c.text(name)) }) }));
    const status = async (showcase: boolean, name: string) => (await (await createApp(slices, ctx, { showcase })).request(`/api/${name}`)).status;
    expect([await status(false, "credits"), await status(false, "import"), await status(false, "learn")]).toEqual([200, 200, 200]);
    expect([await status(true, "credits"), await status(true, "import"), await status(true, "learn")]).toEqual([200, 404, 200]);
  });

  describe("request limits", () => {
    const echoApp = async () => {
      const api = new Hono().post("/", async (c) => c.json({ got: await c.req.json() }));
      return createApp([{ name: "echo", server: async () => ({ api }) }], ctx);
    };
    const post = async (body: BodyInit, headers: Record<string, string>) => (await echoApp()).request("/api/echo", { method: "POST", body, headers });

    it("accepts a JSON body, with a charset too", async () => {
      expect((await post("{}", { "content-type": "application/json; charset=utf-8" })).status).toBe(200);
    });

    it.each(["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "application/jsonp"])(
      "answers 415 to a %s body",
      async (type) => {
        const response = await post("{}", { "content-type": type });
        expect([response.status, await response.json()]).toEqual([415, { message: "Content-Type must be application/json" }]);
      },
    );

    it("answers 415 to a body with no content type", async () => {
      expect((await post(new Uint8Array([123, 125]), {})).status).toBe(415);
    });

    it("answers 413 to a body over the limit", async () => {
      const response = await post(JSON.stringify({ text: "x".repeat(MAX_BODY_BYTES) }), { "content-type": "application/json" });
      expect([response.status, Object.keys(await response.json())]).toEqual([413, ["message"]]);
    });

    it("lets a GET through without a content type", async () => {
      expect((await (await echoApp()).request("/api/health")).status).toBe(200);
    });
  });

  describe("errors", () => {
    const failing = async (fail: () => never) => createApp([{ name: "boom", server: async () => ({ api: new Hono().get("/", fail) }) }], ctx);

    it("answers an unexpected error with a bare message and no stack", async () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      const app = await failing(() => {
        throw new Error("secret detail at /srv/app.ts:1");
      });
      const response = await app.request("/api/boom");
      expect([response.status, await response.json()]).toEqual([500, { message: "Internal server error" }]);
      expect(logged).toHaveBeenCalledOnce();
      logged.mockRestore();
    });

    it("answers an HTTPException with its status and the one message shape", async () => {
      const app = await failing(() => {
        throw new HTTPException(409, { message: "taken" });
      });
      const response = await app.request("/api/boom");
      expect([response.status, await response.json()]).toEqual([409, { message: "taken" }]);
    });

    it("answers an unknown path with the one message shape", async () => {
      const response = await (await createApp([], ctx)).request("/api/nothing");
      expect([response.status, await response.json()]).toEqual([404, { message: "Not found" }]);
    });
  });
});
