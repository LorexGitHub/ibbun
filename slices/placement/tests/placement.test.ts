import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSessionResolver, type LearnerSession } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId } from "@ibbun/shared";
import { PlacementList, PlacementResult } from "../contract.ts";
import { createPlacementApi } from "../server/routes.ts";

const learner: LearnerSession = { learnerId: LearnerId.parse("4f1c2a3e-0000-4000-8000-000000000001"), role: "learner" };
const NOW = new Date("2026-11-06T09:00:00Z");

const setup = () => {
  const { graph, ids } = n5Fixture();
  const sessions = createFakeSessionResolver();
  const progress = createFakeProgress();
  const api = createPlacementApi({
    graph: createFakeContentGraph(graph),
    progress,
    sessions,
    transact: (work) => work(),
    now: () => NOW,
  });
  const headers = sessions.signIn(learner);
  const get = async (level: string) => api.request(`/${level}`, { headers });
  const post = async (level: string, body: unknown) =>
    api.request(`/${level}`, { method: "POST", headers: new Headers({ ...Object.fromEntries(headers), "content-type": "application/json" }), body: JSON.stringify(body) });
  const raw = (level: string, init: { body: string; contentType?: string }) => {
    const h = new Headers(Object.fromEntries(headers));
    if (init.contentType) h.set("content-type", init.contentType);
    return api.request(`/${level}`, { method: "POST", headers: h, body: init.body });
  };
  return { api, ids, progress, headers, get, post, raw };
};

const parsed = <T>(result: { success: true; data: T } | { success: false; error: Error }): T => {
  if (!result.success) throw result.error;
  return result.data;
};

const list = async (res: Response) => parsed(PlacementList.safeParse(await res.json()));
const result = async (res: Response) => parsed(PlacementResult.safeParse(await res.json()));

describe("placement", () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it("answers 401 without a session", async () => {
    expect((await s.api.request("/N5")).status).toBe(401);
    expect((await s.api.request("/N5", { method: "POST", body: "{}" })).status).toBe(401);
  });

  it("lists the Grammar Points of a level with the pattern its card prints and its meaning, none Known yet", async () => {
    const body = await list(await s.get("N5"));
    expect(body.level).toBe("N5");
    expect(body.items).toHaveLength(10);
    expect(body.items[0]).toEqual({ id: s.ids.grammar["〜です"], label: "〜です", pattern: "です", meaning: "to be (polite)", known: false });
    expect(body.items.some((i) => i.known)).toBe(false);
  });

  it("lists nothing for a level with no content", async () => {
    expect((await list(await s.get("N1"))).items).toEqual([]);
  });

  it("answers 400 for a level that is not a JLPT Level", async () => {
    expect((await s.get("N9")).status).toBe(400);
    expect((await s.post("n5", { studyItemIds: [s.ids.grammar["〜です"]!] })).status).toBe(400);
  });

  it("answers 400 for any query parameter, repeated or not", async () => {
    expect((await s.api.request("/N5?x=1", { headers: s.headers })).status).toBe(400);
    expect((await s.api.request("/N5?x=1&x=2", { headers: s.headers })).status).toBe(400);
  });

  it("makes ticked items Known through manual Reviews, and shows them Known afterwards", async () => {
    const [a, b] = [s.ids.grammar["〜です"]!, s.ids.grammar["〜は"]!];
    const res = await s.post("N5", { studyItemIds: [a, b] });
    expect(await result(res)).toEqual({ recorded: 2 });

    const log = await s.progress.log(learner.learnerId);
    expect(log).toEqual([
      expect.objectContaining({ studyItemId: a, kind: "manual", passed: true, source: "placement", at: NOW.toISOString() }),
      expect.objectContaining({ studyItemId: b, kind: "manual", passed: true, source: "placement", at: NOW.toISOString() }),
    ]);
    const known = (await list(await s.get("N5"))).items.filter((i) => i.known).map((i) => i.id);
    expect(known.sort()).toEqual([a, b].sort());
  });

  it("leaves a placed item to be checked by a later Review", async () => {
    const id = s.ids.grammar["〜です"]!;
    await s.post("N5", { studyItemIds: [id] });
    const item = await s.progress.item(learner.learnerId, id);
    expect(item).toMatchObject({ known: true, introduced: true, mastery: "young" });
    expect(item.due!.getTime()).toBeGreaterThan(NOW.getTime());
    const later = new Date(item.due!.getTime() + 1000);
    expect(await s.progress.due(learner.learnerId, later)).toEqual([id]);
  });

  it("records an item once however often it is submitted", async () => {
    const id = s.ids.grammar["〜です"]!;
    await s.post("N5", { studyItemIds: [id] });
    expect(await result(await s.post("N5", { studyItemIds: [id] }))).toEqual({ recorded: 0 });
    expect(await s.progress.log(learner.learnerId)).toHaveLength(1);
  });

  it("refuses ticks for an item that is not on the level, and records none of the batch", async () => {
    const res = await s.post("N4", { studyItemIds: [s.ids.grammar["〜です"]!] });
    expect(res.status).toBe(400);
    expect(await s.progress.log(learner.learnerId)).toEqual([]);
  });

  it("refuses a repeated id, a submission with an unknown key, and one over the bound", async () => {
    const id = s.ids.grammar["〜です"]!;
    expect((await s.post("N5", { studyItemIds: [id, id] })).status).toBe(400);
    expect((await s.post("N5", { studyItemIds: [id], extra: 1 })).status).toBe(400);
    const many = Array.from({ length: 2001 }, (_, i) => `4f1c2a3e-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const tooMany = await s.post("N5", { studyItemIds: many });
    expect(tooMany.status).toBe(400);
    expect(JSON.stringify(await tooMany.json())).toContain("<=2000");
    expect(await s.progress.log(learner.learnerId)).toEqual([]);
  });

  it("answers 415 for a body that is not JSON, and 400 for JSON that does not parse", async () => {
    const id = s.ids.grammar["〜です"]!;
    const body = JSON.stringify({ studyItemIds: [id] });
    expect((await s.raw("N5", { body, contentType: "text/plain" })).status).toBe(415);
    expect((await s.raw("N5", { body })).status).toBe(415);
    expect((await s.raw("N5", { body, contentType: "application/jsonp" })).status).toBe(415);
    expect((await s.api.request("/N5", { method: "POST", headers: s.headers, body: new TextEncoder().encode(body) })).status).toBe(415);
    expect((await s.raw("N5", { body, contentType: "Application/JSON" })).status).toBe(200);
    expect((await s.raw("N5", { body: "{", contentType: "application/json" })).status).toBe(400);
    expect((await s.raw("N5", { body, contentType: "application/json; charset=utf-8" })).status).toBe(200);
  });

  it("answers 413 for an oversized body", async () => {
    const body = JSON.stringify({ studyItemIds: [], pad: "x".repeat(200_000) });
    expect((await s.raw("N5", { body, contentType: "application/json" })).status).toBe(413);
  });

  it("answers errors as { message }", async () => {
    const res = await s.post("N5", { studyItemIds: [] });
    expect(Object.keys(await res.json())).toEqual(["message"]);
  });

  it("refuses an empty or malformed submission", async () => {
    expect((await s.post("N5", { studyItemIds: [] })).status).toBe(400);
    expect((await s.post("N5", { studyItemIds: ["not-an-id"] })).status).toBe(400);
    expect((await s.post("N5", null)).status).toBe(400);
  });
});
