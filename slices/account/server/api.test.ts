import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeLearningPath } from "@ibbun/learning-path/testing";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId } from "@ibbun/shared";
import { createAccountApi } from "./api.ts";

const learnerId = LearnerId.parse("00000000-0000-4000-8000-0000000000a1");

let sessions: ReturnType<typeof createFakeSessionResolver>;
let headers: Headers;
let app: ReturnType<typeof createAccountApi>;

beforeEach(() => {
  sessions = createFakeSessionResolver();
  headers = sessions.signIn({ learnerId, role: "learner" });
  const contentGraph = createFakeContentGraph(n5Fixture().graph);
  app = createAccountApi({ sessions, learningPath: createFakeLearningPath({ contentGraph, progress: createFakeProgress() }) });
});

const get = (as: Headers | null = headers) => app.request("/active-levels", { headers: as ?? undefined });
const put = (body: unknown, as: Headers | null = headers) =>
  app.request("/active-levels", {
    method: "PUT",
    headers: new Headers({ ...Object.fromEntries(as ?? []), "content-type": "application/json" }),
    body: JSON.stringify(body),
  });

describe("Active Levels", () => {
  it("refuses a visitor", async () => {
    expect((await get(null)).status).toBe(401);
    expect((await put({ levels: ["N4"] }, null)).status).toBe(401);
  });

  it("starts a new Learner on N5", async () => {
    expect(await (await get()).json()).toEqual({ levels: ["N5"] });
  });

  it("saves the chosen levels in order, easiest first, and reads them back", async () => {
    const saved = await put({ levels: ["N3", "unlevelled", "N4"] });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ levels: ["N4", "N3", "unlevelled"] });
    expect(await (await get()).json()).toEqual({ levels: ["N4", "N3", "unlevelled"] });
  });

  it("refuses a level that does not exist and keeps what was saved", async () => {
    await put({ levels: ["N2"] });
    expect((await put({ levels: ["N9"] })).status).toBe(400);
    expect((await put("N2")).status).toBe(400);
    expect(await (await get()).json()).toEqual({ levels: ["N2"] });
  });

  it("refuses unknown keys, empty and repeated lists", async () => {
    for (const body of [{ levels: ["N4"], extra: true }, { levels: [] }, { levels: ["N4", "N4"] }, {}, null, []])
      expect((await put(body)).status, JSON.stringify(body)).toBe(400);
  });

  it("refuses a body that is not JSON", async () => {
    const res = await app.request("/active-levels", { method: "PUT", headers: new Headers({ ...Object.fromEntries(headers), "content-type": "application/json" }), body: "{" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ message: "body is not valid JSON" });
  });

  it("refuses a wrong content type with 415", async () => {
    const res = await app.request("/active-levels", { method: "PUT", headers: new Headers({ ...Object.fromEntries(headers), "content-type": "text/plain" }), body: JSON.stringify({ levels: ["N4"] }) });
    expect(res.status).toBe(415);
    expect(await (await get()).json()).toEqual({ levels: ["N5"] });
  });

  it("refuses an oversized body with 413", async () => {
    expect((await put({ levels: ["N4"], pad: "x".repeat(2000) })).status).toBe(413);
  });

  it("refuses any query parameter, repeated or not", async () => {
    expect((await app.request("/active-levels?a=1", { headers })).status).toBe(400);
    expect((await app.request("/active-levels?a=1&a=2", { headers })).status).toBe(400);
    const res = await app.request("/active-levels?x=1", { method: "PUT", headers: new Headers({ ...Object.fromEntries(headers), "content-type": "application/json" }), body: JSON.stringify({ levels: ["N4"] }) });
    expect(res.status).toBe(400);
  });

  it("answers errors as { message }", async () => {
    expect(Object.keys(await (await put({ levels: [] })).json())).toEqual(["message"]);
  });
});
