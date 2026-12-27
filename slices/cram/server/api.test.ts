import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { z } from "zod";
import { createCramApi } from "./api.ts";
import { MAX_SUBMISSION_BYTES, Verdict, type Question } from "../contract.ts";

const { graph, ids } = n5Fixture();
const learnerId = LearnerId.parse("00000000-0000-4000-8000-0000000000a1");
const otherLearnerId = LearnerId.parse("00000000-0000-4000-8000-0000000000b2");
const MISSING = "00000000-0000-4000-8000-000000000000";
const NOW = new Date("2026-11-06T09:00:00.000Z");

let sessions: ReturnType<typeof createFakeSessionResolver>;
let progress: ReturnType<typeof createFakeProgress>;
let headers: Headers;
let app: ReturnType<typeof createCramApi>;

const depsWith = (g: typeof graph) => ({ contentGraph: createFakeContentGraph(g), progress, sessions, now: () => NOW });

beforeEach(() => {
  sessions = createFakeSessionResolver();
  progress = createFakeProgress();
  headers = sessions.signIn({ learnerId, role: "learner" });
  app = createCramApi(depsWith(structuredClone(graph)));
});

const get = (path: string, as: Headers | null = headers) => app.request(path, { headers: as ?? undefined });
const post = (path: string, body: unknown, as: Headers | null = headers) =>
  app.request(path, {
    method: "POST",
    headers: new Headers({ ...Object.fromEntries(as ?? []), "content-type": "application/json" }),
    body: JSON.stringify(body),
  });

const verdictOf = async (res: Response): Promise<Verdict> => {
  const parsed = Verdict.safeParse(await res.json());
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
};

const question = async (id: string, after?: string): Promise<Question> =>
  (await get(`/items/${id}/question${after ? `?after=${after}` : ""}`)).json();

describe("who may use Cram", () => {
  it.each(["/items?level=N5", `/items/${ids.grammar["〜です"]}/question`])("refuses %s without a session", async (path) => {
    expect((await get(path, null)).status).toBe(401);
  });

  it("refuses an answer without a session", async () => {
    expect((await post("/answers", {}, null)).status).toBe(401);
  });
});

describe("GET /items", () => {
  it("lists a level's Grammar Points and nothing else, whatever the Learner has unlocked", async () => {
    const items = await (await get("/items?level=N5")).json();
    expect(items).toHaveLength(10);
    expect(items.every((i: { type: string }) => i.type === "grammar_point")).toBe(true);
    expect(items.find((i: { id: string }) => i.id === ids.grammar["〜です"])).toMatchObject({ label: "〜です", pattern: "です" });
  });

  it("searches Grammar Points by meaning, and leaves Words and Kanji out of the results", async () => {
    const items = await (await get("/items?q=polite")).json();
    expect(items.map((i: { id: string }) => i.id)).toContain(ids.grammar["〜です"]);
    const mountain = await (await get("/items?q=mountain")).json();
    expect(mountain).toEqual([]);
  });

  it.each([
    "/items?level=N5&type=kanji",
    "/items?level=N5&extra=1",
    "/items?level=N5&level=N4",
    "/items?q=a&q=b",
    "/items?q=",
    "/items?q=%20%20",
    "/items?level=",
    "/items?level=n5",
    "/items?level=N5&mastery=new&mastery=young",
  ])("answers 400 for %s", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ message: expect.any(String) });
  });

  it("answers 400 for a search longer than 100 characters, and accepts one of exactly 100", async () => {
    expect((await get(`/items?q=${"a".repeat(101)}`)).status).toBe(400);
    expect((await get(`/items?q=${"a".repeat(100)}`)).status).toBe(200);
  });

  it("answers 400 when it is given neither a search nor a level", async () => {
    expect((await get("/items")).status).toBe(400);
    expect((await get("/items?level=N9")).status).toBe(400);
  });
});

describe("GET /items/:id/question", () => {
  it("answers a question for a Grammar Point", async () => {
    const res = await get(`/items/${ids.grammar["〜です"]}/question`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ studyItemId: ids.grammar["〜です"], sentence: { target: "です" } });
  });

  it("rotates to another Example after the one the Learner just saw", async () => {
    const first = await question(ids.grammar["〜です"]!);
    expect((await question(ids.grammar["〜です"]!, first.exampleId)).exampleId).not.toBe(first.exampleId);
  });

  it("answers 404 for an unknown Study Item and for one with no approved Example", async () => {
    expect((await get("/items/00000000-0000-4000-8000-000000000000/question")).status).toBe(404);
    const bare = createCramApi(depsWith({ ...structuredClone(graph), example: [] }));
    expect((await bare.request(`/items/${ids.grammar["〜です"]}/question`, { headers })).status).toBe(404);
  });

  it("answers 404 for a Word: Cram practises Grammar Points only", async () => {
    expect((await get(`/items/${ids.words["山"]}/question`)).status).toBe(404);
  });

  it("answers 400 for an id that is not a Study Item id", async () => {
    expect((await get("/items/nope/question")).status).toBe(400);
  });

  it.each(["after=nope", "after=", "after=a&after=b", "extra=1"])("answers 400 for the query ?%s", async (query) => {
    expect((await get(`/items/${ids.grammar["〜です"]}/question?${query}`)).status).toBe(400);
  });

  it("answers 404 for a well-formed Example id that is not on the Study Item's page", async () => {
    expect((await get(`/items/${ids.grammar["〜です"]}/question?after=${MISSING}`)).status).toBe(404);
  });
});

describe("POST /answers", () => {
  const submission = async (input: string, extra: object = {}) => {
    const q = await question(ids.grammar["〜です"]!);
    return { studyItemId: q.studyItemId, exampleId: q.exampleId, facets: [{ facet: "japanese", input }], attempts: [], hintsOpened: [], revealed: false, ...extra };
  };

  it("grades a right answer on the server and logs it as `cram` with the facet detail", async () => {
    const res = await post(
      "/answers",
      await submission("です", { hintsOpened: ["hint"], timeToAnswerMs: 4200, attempts: [{ facet: "japanese", input: "は" }] }),
    );
    expect(await res.json()).toEqual({
      status: "graded",
      passed: true,
      results: [{ facet: "japanese", outcome: "pass", matchedAnswerId: expect.any(String) }],
    });
    const [review] = await progress.log(learnerId);
    expect(review).toMatchObject({
      learnerId,
      studyItemId: ids.grammar["〜です"],
      kind: "cram",
      passed: true,
      at: NOW.toISOString(),
      hintsOpened: ["hint"],
      revealed: false,
      timeToAnswerMs: 4200,
      attempts: [{ facet: "japanese", input: "は" }],
      facets: [{ facet: "japanese", rawInput: "です", normalisedInput: "です", outcome: "pass" }],
    });
  });

  it("logs a wrong answer as a failed `cram` Review", async () => {
    const body = await verdictOf(await post("/answers", await submission("は")));
    expect(body).toMatchObject({ status: "graded", passed: false });
    expect((await progress.log(learnerId))[0]).toMatchObject({ kind: "cram", passed: false, facets: [{ outcome: "fail" }] });
  });

  it("neither schedules the Study Item nor changes its Mastery, whatever the Learner answers", async () => {
    await post("/answers", await submission("です"));
    await post("/answers", await submission("は"));
    const item = await progress.item(learnerId, ids.grammar["〜です"]!);
    expect(item).toMatchObject({ mastery: "new", known: false, introduced: false, due: null });
    expect(await progress.items(learnerId)).toEqual([]);
    expect(await progress.due(learnerId, new Date("2030-01-01"))).toEqual([]);
  });

  it("leaves a Study Item that is already being learned exactly as it was", async () => {
    const studyItemId = ids.grammar["〜です"]!;
    await progress.record({ learnerId, studyItemId, kind: "srs", passed: true, at: "2026-11-01T09:00:00.000Z" });
    const before = await progress.item(learnerId, studyItemId);
    await post("/answers", await submission("は"));
    await post("/answers", await submission("です"));
    expect(await progress.item(learnerId, studyItemId)).toEqual(before);
  });

  it("asks again, logging nothing, when the answer has Latin letters", async () => {
    const body = await verdictOf(await post("/answers", await submission("yama?")));
    expect(body).toMatchObject({ status: "retry", results: [{ outcome: "retry" }] });
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it.each(["", "   ", "\u3000"])("rejects a blank answer %j unless it is revealed", async (input) => {
    expect((await post("/answers", await submission(input))).status).toBe(400);
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it("counts Show answer as a fail whatever was typed, and logs that it was revealed", async () => {
    const body = await verdictOf(await post("/answers", await submission("", { revealed: true })));
    expect(body).toMatchObject({ status: "graded", passed: false });
    expect((await progress.log(learnerId))[0]).toMatchObject({ passed: false, revealed: true, facets: [{ facet: "japanese", outcome: "fail" }] });
  });

  it("rejects a submission whose facets are not the ones the Example asks", async () => {
    const unasked = { ...(await submission("です")), facets: [{ facet: "meaning", input: "to be" }] };
    const extra = {
      ...(await submission("です")),
      facets: [
        { facet: "japanese", input: "です" },
        { facet: "meaning", input: "to be" },
      ],
    };
    const twice = {
      ...(await submission("です")),
      facets: [
        { facet: "japanese", input: "です" },
        { facet: "japanese", input: "です" },
      ],
    };
    for (const body of [unasked, extra, twice]) expect((await post("/answers", body)).status).toBe(400);
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it("rejects an Example that does not belong to the Study Item, and a malformed body", async () => {
    const other = await question(ids.grammar["〜は"]!);
    const body = { ...(await submission("です")), exampleId: other.exampleId };
    expect((await post("/answers", body)).status).toBe(404);
    expect((await post("/answers", { nonsense: true })).status).toBe(400);
    expect((await app.request("/answers", { method: "POST", headers: new Headers({ ...Object.fromEntries(headers), "content-type": "application/json" }), body: "not json" })).status).toBe(400);
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it("refuses to grade an answer for a Word, even with a real Example", async () => {
    const page = (await createFakeContentGraph(graph).studyItem(ids.grammar["〜です"]!))!;
    const body = { studyItemId: ids.words["山"], exampleId: page.examples[0]!.id, facets: [{ facet: "japanese", input: "やま" }], attempts: [], hintsOpened: [], revealed: false };
    expect((await post("/answers", body)).status).toBe(404);
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it("answers 404 when the Study Item does not exist", async () => {
    const body = { ...(await submission("です")), studyItemId: MISSING };
    expect((await post("/answers", body)).status).toBe(404);
  });

  it.each<[string, (base: Record<string, unknown>) => Record<string, unknown>]>([
    ["an unknown key", (b) => ({ ...b, extra: 1 })],
    ["an unknown key inside a facet", (b) => ({ ...b, facets: [{ facet: "japanese", input: "です", extra: 1 }] })],
    ["a Study Item id that is not a uuid", (b) => ({ ...b, studyItemId: "nope" })],
    ["an Example id that is not a uuid", (b) => ({ ...b, exampleId: "nope" })],
    ["a missing attempts list", ({ attempts: _a, ...b }) => b],
    ["a missing hintsOpened list", ({ hintsOpened: _h, ...b }) => b],
    ["a missing revealed flag", ({ revealed: _r, ...b }) => b],
    ["no facets", (b) => ({ ...b, facets: [] })],
    ["three facets", (b) => ({ ...b, facets: [1, 2, 3].map(() => ({ facet: "japanese", input: "です" })) })],
    ["an answer of 201 characters", (b) => ({ ...b, facets: [{ facet: "japanese", input: "あ".repeat(201) }] })],
    ["a blank attempt", (b) => ({ ...b, attempts: [{ facet: "japanese", input: " " }] })],
    ["51 attempts", (b) => ({ ...b, attempts: Array.from({ length: 51 }, () => ({ facet: "japanese", input: "は" })) })],
    ["a hint that is not the hint", (b) => ({ ...b, hintsOpened: ["secret"] })],
    ["two hints", (b) => ({ ...b, hintsOpened: ["hint", "hint"] })],
    ["a revealed flag that is a string", (b) => ({ ...b, revealed: "false" })],
    ["a negative time", (b) => ({ ...b, timeToAnswerMs: -1 })],
    ["a fractional time", (b) => ({ ...b, timeToAnswerMs: 1.5 })],
    ["a time over a day", (b) => ({ ...b, timeToAnswerMs: 86_400_001 })],
    ["a facet that does not exist", (b) => ({ ...b, facets: [{ facet: "reading", input: "です" }] })],
  ])("answers 400 for %s", async (_name, change) => {
    const res = await post("/answers", change(await submission("です")));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ message: expect.any(String) });
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it("accepts a time of exactly a day and a full attempts list", async () => {
    const attempts = Array.from({ length: 50 }, () => ({ facet: "japanese", input: "は" }));
    expect((await post("/answers", await submission("です", { timeToAnswerMs: 86_400_000, attempts }))).status).toBe(200);
  });

  const raw = async (contentType: string | null, body: string) =>
    app.request("/answers", { method: "POST", headers: new Headers({ ...Object.fromEntries(headers), ...(contentType ? { "content-type": contentType } : {}) }), body });

  it.each(["text/plain", "application/x-www-form-urlencoded", "application/jsonx", null])("answers 415 for a body sent as %j", async (type) => {
    const res = await raw(type, JSON.stringify(await submission("です")));
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ message: expect.any(String) });
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it("accepts application/json with a charset", async () => {
    expect((await raw("application/json; charset=utf-8", JSON.stringify(await submission("です")))).status).toBe(200);
  });

  it("answers 413 for a body over the limit, before reading it as a submission", async () => {
    const res = await raw("application/json", JSON.stringify({ ...(await submission("です")), padding: "x".repeat(MAX_SUBMISSION_BYTES) }));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ message: expect.any(String) });
  });
});

describe("the cards on the mat", () => {
  const desu = ids.grammar["〜です"]!;
  const taking = async (taken: string, extra: object = {}) => {
    const { studyItemId, exampleId } = await question(desu);
    return { studyItemId, exampleId, facets: [{ facet: "japanese", input: "" }], attempts: [], hintsOpened: [], revealed: false, taken, ...extra };
  };

  it("are the asked Grammar Point's and others of its level, the same ones all day", async () => {
    const { cards } = await question(desu);
    expect(cards.filter((c) => c.studyItemId === desu)).toEqual([{ studyItemId: desu, pattern: "です", meaning: expect.any(String) }]);
    expect(cards.length).toBeGreaterThan(1);
    expect(cards.length).toBeLessThanOrEqual(8);
    expect((await question(desu)).cards).toEqual(cards);
  });

  it("come first from what the Learner has met", async () => {
    const points: { id: StudyItemId }[] = await (await get("/items?level=N5")).json();
    const last = points.at(-1)!.id;
    const matsWithLast = async () => (await Promise.all(points.map(({ id }) => question(id)))).filter(({ cards }) => cards.some((c) => c.studyItemId === last)).length;
    const unmet = await matsWithLast();
    await progress.record({ learnerId, studyItemId: last, kind: "learn", passed: true, at: "2026-11-01T09:00:00.000Z" });
    expect(await matsWithLast()).toBeGreaterThan(unmet);
  });

  it("pass the asked card and log it as tapped, with the schedule left alone", async () => {
    expect(await verdictOf(await post("/answers", await taking(desu)))).toEqual({ status: "graded", passed: true, results: [{ facet: "japanese", outcome: "pass" }] });
    expect(await progress.log(learnerId)).toMatchObject([{ kind: "cram", passed: true, answeredBy: "tap", facets: [{ facet: "japanese", rawInput: "です", normalisedInput: "です", outcome: "pass" }] }]);
    expect(await progress.items(learnerId)).toEqual([]);
  });

  it("fail any other card and log which one was taken", async () => {
    const other = (await question(desu)).cards.find((c) => c.studyItemId !== desu)!;
    expect(await verdictOf(await post("/answers", await taking(other.studyItemId)))).toMatchObject({ status: "graded", passed: false });
    expect(await progress.log(learnerId)).toMatchObject([{ passed: false, answeredBy: "tap", facets: [{ rawInput: other.pattern, outcome: "fail" }] }]);
  });

  it("leave a typed answer logged as typed, and a revealed one as neither", async () => {
    const { taken: _, ...typed } = await taking(desu, { facets: [{ facet: "japanese", input: "です" }] });
    await post("/answers", typed);
    await post("/answers", { ...typed, revealed: true });
    expect((await progress.log(learnerId)).map((r) => r.answeredBy)).toEqual(["type", undefined]);
  });

  it("answer 404 for a card that is not a Grammar Point's", async () => {
    for (const taken of [MISSING, ids.words["山"]!]) expect((await post("/answers", await taking(taken))).status).toBe(404);
    expect(await progress.log(learnerId)).toEqual([]);
  });

  it("answer 400 for a taken card with a typed answer, with a reveal, or with an id that is none", async () => {
    const typed = await taking(desu, { facets: [{ facet: "japanese", input: "です" }] });
    for (const body of [typed, await taking(desu, { revealed: true }), await taking("nope")]) expect((await post("/answers", body)).status).toBe(400);
    expect(await progress.log(learnerId)).toEqual([]);
  });
});

describe("GET /items with the Learner's Mastery", () => {
  type Listed = { id: string; mastery: string };
  const list = async (query: string): Promise<Listed[]> => (await get(`/items?${query}`)).json();
  const yama = ids.grammar["〜です"]!;
  const learn = () => progress.record({ learnerId, studyItemId: yama, kind: "learn", passed: true, at: "2026-11-01T09:00:00.000Z" });

  it("marks every item New for a Learner who has learned nothing", async () => {
    expect(new Set((await list("level=N5")).map((i) => i.mastery))).toEqual(new Set(["new"]));
  });

  it("puts the Learner's own Mastery on what they have learned, in a level and in a search", async () => {
    await learn();
    const mine = (await progress.item(learnerId, yama)).mastery;
    expect(mine).not.toBe("new");
    expect((await list("level=N5")).find((i) => i.id === yama)!.mastery).toBe(mine);
    expect((await list("q=polite")).find((i) => i.id === yama)!.mastery).toBe(mine);
    const other = sessions.signIn({ learnerId: otherLearnerId, role: "learner" });
    const theirs: Listed[] = await (await get("/items?level=N5", other)).json();
    expect(theirs.find((i) => i.id === yama)!.mastery).toBe("new");
  });

  it("narrows to one Mastery", async () => {
    await learn();
    const mine = (await progress.item(learnerId, yama)).mastery;
    expect((await list(`level=N5&mastery=${mine}`)).map((i) => i.id)).toEqual([yama]);
    const fresh = await list("level=N5&mastery=new");
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.map((i) => i.id)).not.toContain(yama);
  });

  it("answers 400 for a Mastery it does not know", async () => {
    expect((await get("/items?level=N5&mastery=expert")).status).toBe(400);
  });
});
