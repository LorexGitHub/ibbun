import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import { onError, onNotFound } from "./errors.ts";

const app = new Hono()
  .onError(onError)
  .notFound(onNotFound)
  .get("/boom", () => {
    throw new Error("select * from secrets at /srv/app/stack.ts:1");
  })
  .get("/teapot", () => {
    throw new HTTPException(418, { message: "short and stout" });
  });

describe("error handler", () => {
  it("answers an unexpected error with a fixed message and no stack", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await app.request("/boom");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: "Internal server error" });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("keeps the status of an HTTP exception in the one message shape", async () => {
    const response = await app.request("/teapot");
    expect(response.status).toBe(418);
    expect(await response.json()).toEqual({ message: "short and stout" });
  });

  it("answers an unknown route with 404 and the one message shape", async () => {
    const response = await app.request("/nowhere");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: "Not found" });
  });
});
