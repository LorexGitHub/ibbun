import { describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { LevelPage, Today } from "../contract.ts";
import { createDashboardApi } from "./api.ts";
import { parsedAs } from "./parsed-as.ts";

const { graph, ids } = n5Fixture();
const mine = parsedAs(LearnerId, "00000000-0000-7000-8000-0000000000aa");
const NOW = new Date("2026-03-10T18:00:00Z");

const setup = () => {
  const sessions = createFakeSessionResolver();
  const progress = createFakeProgress();
  const deps = { sessions, progress, texts: createFakeTexts(), contentGraph: createFakeContentGraph(graph), batchSize: async () => 5, now: () => NOW };
  const api = createDashboardApi(deps);
  return { api, sessions, progress };
};

describe("GET /today", () => {
  it("refuses a request without a session", async () => {
    const { api } = setup();
    expect((await api.request("/today")).status).toBe(401);
  });

  it("answers the logged-in Learner's own Today", async () => {
    const { api, sessions, progress } = setup();
    const grammar = Object.values(ids.grammar)[0]!;
    await progress.record({ learnerId: mine, studyItemId: parsedAs(StudyItemId, grammar), kind: "manual", passed: true, at: "2026-03-01T09:00:00Z" });
    const headers = sessions.signIn({ learnerId: mine, role: "learner" });
    const response = await api.request("/today", { headers });
    expect(response.status).toBe(200);
    const today = parsedAs(Today, await response.json());
    expect(today.due).toBe(1);
    expect(today.levels[0]).toEqual({ level: "N5", total: Object.keys(ids.grammar).length, known: 1 });
  });

  it("shows another Learner nothing of theirs", async () => {
    const { api, sessions, progress } = setup();
    await progress.record({ learnerId: mine, studyItemId: parsedAs(StudyItemId, Object.values(ids.grammar)[0]!), kind: "manual", passed: true, at: "2026-03-01T09:00:00Z" });
    const headers = sessions.signIn({ learnerId: parsedAs(LearnerId, "00000000-0000-7000-8000-0000000000bb"), role: "learner" });
    const today = parsedAs(Today, await (await api.request("/today", { headers })).json());
    expect(today.due).toBe(0);
  });
});

describe("GET /today query", () => {
  it.each(["/today?x=1", "/today?x=1&x=2", "/today?level=N5"])("answers 400 for %s", async (path) => {
    const { api, sessions } = setup();
    const response = await api.request(path, { headers: sessions.signIn({ learnerId: mine, role: "learner" }) });
    expect(response.status).toBe(400);
    expect(Object.keys(await response.json())).toEqual(["message"]);
  });
});

describe("GET /levels/:level", () => {
  it("refuses a request without a session", async () => {
    const { api } = setup();
    expect((await api.request("/levels/n5")).status).toBe(401);
  });

  it("answers one JLPT Level for the logged-in Learner", async () => {
    const { api, sessions, progress } = setup();
    await progress.record({ learnerId: mine, studyItemId: parsedAs(StudyItemId, Object.values(ids.grammar)[0]!), kind: "manual", passed: true, at: "2026-03-01T09:00:00Z" });
    const headers = sessions.signIn({ learnerId: mine, role: "learner" });
    const response = await api.request("/levels/N5", { headers });
    expect(response.status).toBe(200);
    const page = parsedAs(LevelPage, await response.json());
    expect(page.level).toBe("N5");
    expect(page.grammarPoint.known).toBe(1);
    expect(page.due).toBe(1);
  });

  it.each(["n5", "n3", "N6", "N", "N55", "%20N5"])("answers 400 for the level %s", async (level) => {
    const { api, sessions } = setup();
    const response = await api.request(`/levels/${level}`, { headers: sessions.signIn({ learnerId: mine, role: "learner" }) });
    expect(response.status).toBe(400);
    expect(Object.keys(await response.json())).toEqual(["message"]);
  });

  it.each(["/levels/N5?x=1", "/levels/N5?level=N5&level=N5"])("answers 400 for the query of %s", async (path) => {
    const { api, sessions } = setup();
    const headers = sessions.signIn({ learnerId: mine, role: "learner" });
    expect((await api.request(path, { headers })).status).toBe(400);
  });
});
