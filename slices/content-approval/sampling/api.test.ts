import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { createFakeJobs } from "@ibbun/jobs";
import { createFakeProgress } from "@ibbun/progress/testing";
import type { LearnerId } from "@ibbun/shared";
import { wireOf, SpotChecksWire, KindReportWire } from "../src/wire.ts";
import { createSamplingApi } from "./api.ts";
import { DEFAULT_SAMPLING } from "./config.ts";
import { createSampling } from "./sampler.ts";
import { createMemoryStore } from "./store.ts";
import type { Authoring, Decision } from "@ibbun/content-graph/authoring";
import type { Sampling } from "./sampler.ts";

const verdictNow = async (sampling: Sampling, authoring: Authoring, id: string, decision: "confirm" | "reject", note: string | null = null) => {
  const sample = await sampling.sample(id);
  return sampling.verdict(id, decision, note, await authoring.versions((sample?.unit ?? []).map((r) => r.id)));
};

const decideNow = async (a: Authoring, decision: Omit<Decision, "expectedVersion">) => a.decide({ ...decision, expectedVersion: await a.version(decision.recordId) });

const setup = async () => {
  const graph = emptyGraph();
  const authoring = createFakeAuthoring(graph);
  const sessions = createFakeSessionResolver();
  const sampling = createSampling({ store: createMemoryStore(), authoring, progress: createFakeProgress(), jobs: createFakeJobs(), config: { ...DEFAULT_SAMPLING, calibration: 5 } });
  const api = createSamplingApi({ authoring, sampling, sessions });
  const as = (role: "learner" | "supervisor") => sessions.signIn({ learnerId: randomUUID() as LearnerId, role });

  const provenanceId = randomUUID();
  graph.provenance.push({ id: provenanceId, source: { kind: "generated", model: "sonnet", promptTemplateVersion: "p1", generationRunId: randomUUID() }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] });
  const life = { approval: "approved" as const, retired: false, provenanceId };
  const [sentenceId, exampleId] = [randomUUID(), randomUUID()];
  graph.sentence.push({ id: sentenceId, text: "水を飲む。", translationEn: "I drink water.", tokens: [], unlevelledWordCount: 0, ...life });
  graph.example.push({ id: exampleId, sentenceId, studyItemId: randomUUID(), spanStart: 0, spanEnd: 1, targetSenseId: null, hint: null, comprehensionQuestion: null, ...life });
  const explanationId = randomUUID();
  graph.japaneseExplanation.push({ id: explanationId, wordSenseId: null, grammarPointId: randomUUID(), text: "水を口にいれる。", ...life });
  const base = { model: "opus", rubricVersion: "v1", requestId: randomUUID() };
  await sampling.admit({ kind: "example", primary: { table: "example", id: exampleId }, unit: [{ table: "example", id: exampleId }], ...base });
  await sampling.admit({ kind: "japanese-explanation", primary: { table: "japaneseExplanation", id: explanationId }, unit: [{ table: "japaneseExplanation", id: explanationId }], ...base });

  const call = (method: string, path: string, headers: Headers, body?: unknown) =>
    api.request(path, { method, headers: new Headers({ ...Object.fromEntries(headers), "content-type": "application/json" }), body: body === undefined ? undefined : JSON.stringify(body) });
  return { graph, authoring, sampling, api, as, call, exampleId, explanationId, sentenceId };
};

describe("the spot-check API", () => {
  it("is for supervisors only", async () => {
    const { api, call, as } = await setup();
    expect((await api.request("/spot-checks")).status).toBe(401);
    expect((await call("GET", "/spot-checks", as("learner"))).status).toBe(403);
    expect((await call("POST", "/re-reviews", as("learner"), { model: "opus" })).status).toBe(403);
    expect((await call("GET", "/spot-checks", as("supervisor"))).status).toBe(200);
  });

  it("lists pending samples with what to read, and the state of every kind", async () => {
    const { call, as } = await setup();
    const body = await wireOf(await call("GET", "/spot-checks", as("supervisor")), SpotChecksWire);
    expect(body.samples).toMatchObject([
      { kind: "example", reason: "calibration", text: "水を飲む。", translation: "I drink water.", model: "opus", rubricVersion: "v1" },
      { kind: "japanese-explanation", text: "水を口にいれる。" },
    ]);
    expect(body.kinds).toMatchObject([
      { kind: "example", paused: false, calibrationLeft: 4, sampled: 0, errorRate: 0 },
      { kind: "japanese-explanation", paused: false },
      { kind: "grammar-fields", paused: false },
      { kind: "practice-text", paused: false },
    ]);
  });

  it("lists settled samples under ?status= and refuses an unknown one", async () => {
    const { call, as } = await setup();
    const supervisor = as("supervisor");
    const [first] = (await wireOf(await call("GET", "/spot-checks", supervisor), SpotChecksWire)).samples;
    await call("POST", `/spot-checks/${first!.id}/verdict`, supervisor, { expectedVersions: first!.versions, verdict: "confirm" });
    const settled = await wireOf(await call("GET", "/spot-checks?status=confirmed", supervisor), SpotChecksWire);
    expect(settled.samples.map((s) => s.id)).toEqual([first!.id]);
    expect((await call("GET", "/spot-checks?status=nope", supervisor)).status).toBe(400);
  });

  it("takes a rejected sample down and reports the error rate", async () => {
    const { call, as, graph, exampleId } = await setup();
    const supervisor = as("supervisor");
    const [first] = (await wireOf(await call("GET", "/spot-checks", supervisor), SpotChecksWire)).samples;
    const response = await call("POST", `/spot-checks/${first!.id}/verdict`, supervisor, { expectedVersions: first!.versions, verdict: "reject", note: "wrong sense" });
    const body = await wireOf(response, z.strictObject({ settled: z.uuid(), kinds: z.array(KindReportWire) }));
    expect(graph.example.find((e) => e.id === exampleId)!.approval).toBe("rejected");
    expect(body.kinds[0]).toMatchObject({ kind: "example", paused: true, errorRate: 1 });
  });

  it("answers 400 for a bad verdict, 404 for an unknown sample and 409 for one already settled", async () => {
    const { call, as } = await setup();
    const supervisor = as("supervisor");
    const [first] = (await wireOf(await call("GET", "/spot-checks", supervisor), SpotChecksWire)).samples;
    expect((await call("POST", `/spot-checks/${first!.id}/verdict`, supervisor, { expectedVersions: first!.versions, verdict: "maybe" })).status).toBe(400);
    expect((await call("POST", `/spot-checks/${randomUUID()}/verdict`, supervisor, { expectedVersions: first!.versions, verdict: "confirm" })).status).toBe(404);
    expect((await call("POST", `/spot-checks/${first!.id}/verdict`, supervisor, { expectedVersions: first!.versions, verdict: "confirm" })).status).toBe(200);
    expect((await call("POST", `/spot-checks/${first!.id}/verdict`, supervisor, { expectedVersions: first!.versions, verdict: "confirm" })).status).toBe(409);
  });

  it("answers 409 for a verdict on a record that changed since the list was loaded", async () => {
    const { call, as, graph, authoring, exampleId } = await setup();
    const supervisor = as("supervisor");
    const [first] = (await wireOf(await call("GET", "/spot-checks", supervisor), SpotChecksWire)).samples;
    await authoring.update("example", { id: exampleId }, { hint: "edited on the other machine" }, await authoring.version(exampleId));
    const response = await call("POST", `/spot-checks/${first!.id}/verdict`, supervisor, { expectedVersions: first!.versions, verdict: "reject" });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ message: expect.stringContaining("changed since it was loaded") });
    expect(graph.example.find((e) => e.id === exampleId)!.approval).toBe("approved");
  });

  it("answers 400 for a verdict that leaves out a record's version", async () => {
    const { call, as } = await setup();
    const supervisor = as("supervisor");
    const [first, second] = (await wireOf(await call("GET", "/spot-checks", supervisor), SpotChecksWire)).samples;
    const post = (body: unknown) => call("POST", `/spot-checks/${first!.id}/verdict`, supervisor, body);
    expect((await post({ verdict: "confirm" })).status).toBe(400);
    expect((await post({ verdict: "confirm", expectedVersions: second!.versions })).status).toBe(400);
  });

  it("shows a record by its Sentence and says so when a record is gone", async () => {
    const { call, as, sampling, sentenceId } = await setup();
    const clip = { table: "sentence" as const, id: sentenceId };
    await sampling.admit({ kind: "example", model: "opus", rubricVersion: "v2", primary: clip, unit: [clip], requestId: randomUUID() });
    const gone = { table: "sentence" as const, id: randomUUID() };
    await sampling.admit({ kind: "example", model: "opus", rubricVersion: "v2", primary: gone, unit: [gone], requestId: randomUUID() });
    const body = await wireOf(await call("GET", "/spot-checks", as("supervisor")), SpotChecksWire);
    expect(body.samples.slice(-2)).toMatchObject([{ text: "水を飲む。" }, { text: `sentence ${gone.id}` }]);
  });

  it("resumes a paused kind", async () => {
    const { call, as, authoring, sampling } = await setup();
    const supervisor = as("supervisor");
    const [first] = await sampling.samples({ status: "pending" });
    await verdictNow(sampling, authoring, first!.id, "reject");
    expect((await sampling.reports())[0]!.paused).toBe(true);
    const body = await wireOf(await call("POST", "/kinds/example/resume", supervisor), z.strictObject({ kinds: z.array(KindReportWire) }));
    expect(body.kinds[0]!.paused).toBe(false);
    expect((await call("POST", "/kinds/nonsense/resume", supervisor)).status).toBe(400);
  });

  it("queues a re-review by Generation Run, rubric version or model, and wants at least one", async () => {
    const { call, as, authoring, sampling, exampleId } = await setup();
    const supervisor = as("supervisor");
    await verdictNow(sampling, authoring, (await sampling.samples({ kind: "example" }))[0]!.id, "confirm");
    await decideNow(authoring, { recordTable: "example", recordId: exampleId, outcome: "approved", decider: { kind: "reviewer", model: "opus", rubricVersion: "v1" } });
    expect((await call("POST", "/re-reviews", supervisor, {})).status).toBe(400);
    expect((await call("POST", "/re-reviews", supervisor, null)).status).toBe(400);
    expect(await (await call("POST", "/re-reviews", supervisor, { rubricVersion: "v9" })).json()).toEqual({ queued: 0 });
    expect(await (await call("POST", "/re-reviews", supervisor, { model: "opus", rubricVersion: "v1" })).json()).toEqual({ queued: 1 });
  });

  it("refuses bad status queries, ids and verdict bodies", async () => {
    const { call, as, api } = await setup();
    const supervisor = as("supervisor");
    const [first] = (await wireOf(await call("GET", "/spot-checks", supervisor), SpotChecksWire)).samples;
    const verdict = `/spot-checks/${first!.id}/verdict`;
    expect((await call("GET", "/spot-checks?status=pending&status=confirmed", supervisor)).status).toBe(400);
    expect((await call("GET", "/spot-checks?status=", supervisor)).status).toBe(400);
    expect((await call("GET", "/spot-checks?statu=pending", supervisor)).status).toBe(400);
    expect((await call("POST", "/spot-checks/nope/verdict", supervisor, { expectedVersions: first!.versions, verdict: "confirm" })).status).toBe(400);
    expect((await call("POST", verdict, supervisor, { expectedVersions: first!.versions, verdict: "confirm", extra: 1 })).status).toBe(400);
    expect((await call("POST", verdict, supervisor, { expectedVersions: first!.versions, verdict: "confirm", note: "   " })).status).toBe(400);
    expect((await call("POST", verdict, supervisor, { expectedVersions: first!.versions, verdict: "confirm", note: "x".repeat(2001) })).status).toBe(400);
    const notJson = await api.request(verdict, { method: "POST", headers: new Headers({ ...Object.fromEntries(supervisor), "content-type": "application/json" }), body: "{" });
    expect(notJson.status).toBe(400);
    expect(await notJson.json()).toEqual({ message: expect.any(String) });
  });

  it("answers 415 for a body that is not JSON and 413 for an oversized one", async () => {
    const { api, as, call } = await setup();
    const supervisor = as("supervisor");
    const [first] = (await wireOf(await call("GET", "/spot-checks", supervisor), SpotChecksWire)).samples;
    const send = (type: string, body: string) =>
      api.request(`/spot-checks/${first!.id}/verdict`, { method: "POST", headers: new Headers({ ...Object.fromEntries(supervisor), "content-type": type }), body });
    expect((await send("text/plain", JSON.stringify({ expectedVersions: first!.versions, verdict: "confirm" }))).status).toBe(415);
    expect((await send("application/json", JSON.stringify({ expectedVersions: first!.versions, verdict: "confirm", note: "x".repeat(5000) }))).status).toBe(413);
  });

  it("refuses a resume with a body, and a re-review with unknown keys, a bad run id or blank values", async () => {
    const { call, as } = await setup();
    const supervisor = as("supervisor");
    expect((await call("POST", "/kinds/example/resume", supervisor, { force: true })).status).toBe(400);
    expect((await call("POST", "/re-reviews", supervisor, { model: "opus", extra: 1 })).status).toBe(400);
    expect((await call("POST", "/re-reviews", supervisor, { generationRunId: "nope" })).status).toBe(400);
    expect((await call("POST", "/re-reviews", supervisor, { model: "  " })).status).toBe(400);
  });
});
