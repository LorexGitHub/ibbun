import type { Slice } from "@ibbun/slice";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverSlices } from "../slices.ts";
import { createTrialServer } from "./server.ts";

const modules = import.meta.glob<{ default: Slice }>("../../../../slices/*/register.ts", { eager: true });
const ADMIN = ["import", "content-generation", "content-approval"];

const start = async (slices = discoverSlices(modules)) => {
  const answer = await createTrialServer(slices);
  return async (method: string, path: string, body?: unknown) => {
    const response = await answer(
      new Request(`http://app.test/api${path}`, { method, headers: { "content-type": "application/json" }, ...(body !== undefined && { body: JSON.stringify(body) }) }),
    );
    return { status: response.status, body: await response.json() };
  };
};

afterEach(() => vi.restoreAllMocks());

describe("the server a trial runs in the page", () => {
  it("has every slice a Learner uses, and no admin slice", () => {
    const without = discoverSlices(modules).filter((s) => !s.trial).map((s) => s.name);
    expect(without.sort()).toEqual([...ADMIN].sort());
  });

  it("carries progress from Placement to Today, the Library and a Practice Text without any network call", async () => {
    const network = vi.spyOn(globalThis, "fetch");
    const ask = await start();
    const { items } = (await ask("GET", "/placement/N5")).body;
    const studyItemIds = items.map((i: { id: string }) => i.id);
    expect((await ask("POST", "/placement/N5", { studyItemIds })).body).toEqual({ recorded: 10 });
    expect((await ask("GET", "/dashboard/today")).body.levels[0]).toEqual({ level: "N5", total: 10, known: 10 });
    expect((await ask("GET", `/browse/items/${studyItemIds[0]}`)).body.introduced).toBe(true);
    expect((await ask("POST", "/reading/practice/texts", { level: "N5", passageType: "diary", length: "short" })).body.status).toBe("ready");
    expect(network).not.toHaveBeenCalled();
  });

  it("starts each trial from nothing", async () => {
    const first = await start();
    await first("PUT", "/auth/preferences", { batchSize: 2 });
    expect((await first("GET", "/auth/preferences")).body.batchSize).toBe(2);
    expect((await (await start())("GET", "/auth/preferences")).body.batchSize).toBe(5);
  });

  it("answers an unknown route itself", async () => {
    expect(await (await start())("GET", "/content-approval/queue")).toEqual({ status: 404, body: { message: "This is not part of the trial." } });
  });

  it("tells a slice the body's length, and reports a crash as an error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const crash = new Error("boom");
    const api = new Hono()
      .post("/length", (c) => c.json({ length: c.req.header("content-length"), type: c.req.header("content-type") }))
      .get("/crash", () => {
        throw crash;
      });
    const ask = await start([{ name: "a", trial: async () => ({ api }) }]);
    expect((await ask("POST", "/a/length", "水")).body).toEqual({ length: "5", type: "application/json" });
    expect(await ask("GET", "/a/crash")).toEqual({ status: 500, body: { message: "Something went wrong in the trial." } });
    expect(log).toHaveBeenCalledWith(crash);
  });
});
