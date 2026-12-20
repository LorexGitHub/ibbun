import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { createFakeTexts } from "@ibbun/progress/testing";
import type { LearnerId } from "@ibbun/shared";
import { createConfidenceApi } from "./api.ts";
import { ConfidenceWire, wireOf } from "./wire.ts";

const NOW = new Date("2026-12-20T12:00:00Z");
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

const setup = async () => {
  const graph = emptyGraph();
  const authoring = createFakeAuthoring(graph, { now: () => NOW, newId: randomUUID });
  const texts = createFakeTexts();
  const sessions = createFakeSessionResolver();
  const api = createConfidenceApi({ authoring, texts, sessions, now: () => NOW, config: { lowShareThreshold: 0.1 } });
  const as = (role: "learner" | "supervisor") => sessions.signIn({ learnerId: randomUUID() as LearnerId, role });
  const get = (query: string, headers: Headers = as("supervisor")) => api.request(`/${query}`, { headers });

  const learnerId = randomUUID() as LearnerId;
  const writeText = async (at: Date, confidence: "high" | "medium" | "low" | null, cost: number) => {
    const passageId = randomUUID();
    const text = await texts.record({ kind: "batch", learnerId, passageId, at: at.toISOString(), level: "N5", episode: 1, studyItemIds: [randomUUID() as never], episodeSummary: "", cast: [] });
    if (confidence) await texts.setConfidence(learnerId, text.id, confidence);
    const request = await authoring.requestGeneration({ targetId: passageId, kind: "batch-text", reason: "r" });
    const at2 = new Date(at.getTime());
    graph.generationRun.push({ id: randomUUID(), requestId: request.id, model: "m", promptTemplateVersion: "batch-text/1", inputs: [], tokens: 30, inputTokens: 20, outputTokens: 10, cost, at: at2 });
    return passageId;
  };
  return { graph, authoring, texts, api, as, get, writeText };
};

describe("the Confidence API", () => {
  it("is for supervisors only", async () => {
    const { api, get, as } = await setup();
    expect((await api.request("/?range=7d")).status).toBe(401);
    expect((await get("?range=7d", as("learner"))).status).toBe(403);
    expect((await get("?range=7d")).status).toBe(200);
  });

  it("reports the last 7 days, leaving older texts to the 30 day range", async () => {
    const { get, writeText } = await setup();
    await writeText(daysAgo(1), "high", 0.004);
    await writeText(daysAgo(3), "low", 0.006);
    await writeText(daysAgo(10), "medium", 0.01);
    const week = await wireOf(await get("?range=7d"), ConfidenceWire);
    expect(week).toMatchObject({ range: "7d", confidence: { texts: 2, shares: { high: 0.5, medium: 0, low: 0.5 } }, lowShareThreshold: 0.1, lowOverThreshold: true });
    expect(week.cost.texts).toBe(2);
    expect(week.cost.total.mean).toBeCloseTo(0.005);
    const month = await wireOf(await get("?range=30d"), ConfidenceWire);
    expect(month).toMatchObject({ range: "30d", confidence: { texts: 3 } });
  });

  it("reports a quiet range as empty figures", async () => {
    const { get } = await setup();
    const body = await wireOf(await get("?range=7d"), ConfidenceWire);
    expect(body).toMatchObject({ confidence: { texts: 0, shares: null }, withoutText: 0, lowOverThreshold: false, cost: { texts: 0, total: { mean: null } } });
  });

  it.each(["", "?range=", "?range=1d", "?range=7D", "?range=%207d", "?range=7d&range=30d", "?range=7d&x=1", "?x=7d"])("refuses %j with 400", async (query) => {
    const { get } = await setup();
    const response = await get(query);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message: expect.any(String) });
  });
});
