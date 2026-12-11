import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { ServerContext } from "@ibbun/slice";
import { createApp } from "./app.ts";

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

  it("leaves out the Supervisor slices and Credits in showcase mode only", async () => {
    const slices = ["credits", "import", "learn"].map((name) => ({ name, server: async () => ({ api: new Hono().get("/", (c) => c.text(name)) }) }));
    const status = async (name: string, showcase = false) => (await (await createApp(slices, ctx, { showcase })).request(`/api/${name}`)).status;
    expect([await status("credits"), await status("import"), await status("learn")]).toEqual([200, 200, 200]);
    expect([await status("credits", true), await status("import", true), await status("learn", true)]).toEqual([404, 404, 200]);
  });

  it("answers every error in the one message shape", async () => {
    const slices = [{ name: "x", server: async () => ({ api: new Hono().post("/", (c) => c.json({ ok: true })) }) }];
    const app = await createApp(slices, ctx);
    expect(await (await app.request("/api/nowhere")).json()).toEqual({ message: "Not found" });
    const wrongType = await app.request("/api/x", { method: "POST", body: "a=1", headers: { "content-type": "text/plain" } });
    expect(wrongType.status).toBe(415);
    const tooBig = await app.request("/api/x", { method: "POST", body: "a".repeat(1024 * 1024 + 1), headers: { "content-type": "application/json" } });
    expect(tooBig.status).toBe(413);
  });
});
