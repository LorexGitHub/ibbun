import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { createFakeAnswerFlags } from "@ibbun/content-graph/flags/testing";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { parsed } from "../parse.ts";
import { createFlagsApi } from "./api.ts";

const GRAMMAR_POINT = parsed(StudyItemId, "00000000-0000-4000-8000-000000000001");
const EXAMPLE = "00000000-0000-4000-8000-0000000000e1";
const AT = "2026-11-06T09:00:00.000Z";

const setup = () => {
  const sessions = createFakeSessionResolver();
  const progress = createFakeProgress();
  const graph = emptyGraph();
  const learnerId = parsed(LearnerId, "00000000-0000-4000-8000-00000000000a");
  const headers = sessions.signIn({ learnerId, role: "learner" });
  const api = createFlagsApi({ sessions, progress, answerFlags: createFakeAnswerFlags(graph) });
  const review = (detail: object = {}) =>
    progress.record({
      learnerId,
      studyItemId: GRAMMAR_POINT,
      kind: "srs",
      passed: false,
      at: AT,
      exampleId: EXAMPLE,
      facets: [{ facet: "cloze", rawInput: "みづ", normalisedInput: "みづ", outcome: "fail" }],
      ...detail,
    });
  const flag = (body: unknown, as: Headers = headers) =>
    api.request("/flag", { method: "POST", body: JSON.stringify(body), headers: new Headers([...as, ["content-type", "application/json"]]) });
  const flagRaw = (body: string, type: string | null) =>
    api.request("/flag", { method: "POST", body, headers: new Headers([...headers, ...(type ? [["content-type", type]] : [])] as [string, string][]) });
  const queued = () => createFakeAuthoring(graph).queue({ reason: "answer flag" });
  return { sessions, progress, learnerId, review, flag, flagRaw, queued };
};

describe("flagging a graded facet", () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it("refuses a request with no session", async () => {
    expect((await t.flag({}, new Headers())).status).toBe(401);
  });

  it("queues the Example with the Review, the facet and the typed input", async () => {
    const review = await t.review();
    const response = await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" });
    expect(response.status).toBe(201);
    expect(await t.queued()).toMatchObject([{ recordId: EXAMPLE, detail: { reviewId: review.id, facet: "cloze", input: "みづ" } }]);
  });

  it("refuses an input in the request, so the input can only come from the Review log", async () => {
    await t.review();
    const response = await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze", input: "forged" });
    expect(response.status).toBe(400);
    expect(await t.queued()).toEqual([]);
  });

  it("does not regrade the past Review or append to the log", async () => {
    const review = await t.review();
    await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" });
    expect(await t.progress.log(t.learnerId, GRAMMAR_POINT)).toEqual([review]);
  });

  it("queues a repeated flag once", async () => {
    const review = await t.review();
    await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" });
    expect((await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" })).status).toBe(201);
    expect(await t.queued()).toHaveLength(1);
  });

  it("flags the latest Review of the Example, and ignores Reviews of other kinds", async () => {
    await t.review();
    const latest = await t.review();
    await t.review({ kind: "learn" });
    await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" });
    expect((await t.queued())[0]!.detail).toMatchObject({ reviewId: latest.id });
  });

  it("flags a Wrap-Up or Ghost answer too, but not a Learn or Cram one", async () => {
    await t.review({ kind: "wrap-up" });
    expect((await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" })).status).toBe(201);
    const other = setup();
    await other.review({ kind: "cram" });
    expect((await other.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" })).status).toBe(404);
  });

  it("refuses what is not a valid flag", async () => {
    expect((await t.flag({ exampleId: "x" })).status).toBe(400);
  });

  it.each([
    ["a study item that is not an id", { studyItemId: "nope" }],
    ["no example id", { exampleId: undefined }],
    ["an empty example id", { exampleId: "" }],
    ["an example id that is too long", { exampleId: "e".repeat(65) }],
    ["a note, which a flag does not carry", { note: "it was right" }],
    ["no facet", { facet: undefined }],
  ])("refuses %s", async (_, override) => {
    await t.review();
    const response = await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze", ...override });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message: expect.any(String) });
    expect(await t.queued()).toEqual([]);
  });

  it("refuses a body that is not JSON content, is invalid JSON, or is too large", async () => {
    await t.review();
    const body = JSON.stringify({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" });
    expect((await t.flagRaw(body, "text/plain")).status).toBe(415);
    expect((await t.flagRaw(body, null)).status).toBe(415);
    expect((await t.flagRaw("{", "application/json")).status).toBe(400);
    expect((await t.flagRaw(JSON.stringify({ exampleId: "x".repeat(9000) }), "application/json")).status).toBe(413);
    expect(await t.queued()).toEqual([]);
  });

  it("refuses a Review that is not in the Learner's log", async () => {
    expect((await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: "nope", facet: "cloze" })).status).toBe(404);
    const review = await t.review();
    const stranger = t.sessions.signIn({ learnerId: parsed(LearnerId, "00000000-0000-4000-8000-00000000000b"), role: "learner" });
    expect((await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet: "cloze" }, stranger)).status).toBe(404);
  });

  it.each([
    ["a facet the Review did not grade", { facet: "cloze" }, { facets: [] }],
    ["an answer marked right", { facet: "cloze" }, { passed: true, facets: [{ facet: "cloze", rawInput: "水", normalisedInput: "水", outcome: "pass" }] }],
    ["an answer shown by Show answer", { facet: "cloze" }, { revealed: true }],
    ["an empty input", { facet: "cloze" }, { facets: [{ facet: "cloze", rawInput: " ", normalisedInput: "", outcome: "fail" }] }],
  ])("refuses %s", async (_, request, detail) => {
    const review = await t.review(detail);
    expect((await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, ...request })).status).toBe(422);
    expect(await t.queued()).toEqual([]);
  });

  it("refuses a facet that is not the cloze, which is the only facet a Review asks", async () => {
    await t.review();
    for (const facet of ["reading", "meaning"]) {
      expect((await t.flag({ studyItemId: GRAMMAR_POINT, exampleId: EXAMPLE, facet })).status).toBe(400);
    }
    expect(await t.queued()).toEqual([]);
  });
});
