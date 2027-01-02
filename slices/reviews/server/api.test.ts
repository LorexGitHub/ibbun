import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture, type N5Fixture } from "@ibbun/content-graph/testing";
import { createFakeLearners } from "@ibbun/learner/testing";
import { createFakeProgress } from "@ibbun/progress/testing";
import type { LearnerId, StudyItemId } from "@ibbun/shared";
import { parsed } from "../parse.ts";
import { DueResponse, SubmitResponse, type ReviewPrompt, type SubmitRequest } from "../contract.ts";
import { createReviewsApi } from "./api.ts";

const NOW = new Date("2026-11-06T09:00:00.000Z");
const LEARNED = "2026-11-01T09:00:00.000Z";

const setup = async (mutate: (f: N5Fixture) => void = () => undefined) => {
  const fixture = n5Fixture();
  mutate(fixture);
  const sessions = createFakeSessionResolver();
  const learners = createFakeLearners();
  const progress = createFakeProgress();
  const learner = await learners.add({ email: "a@example.com" });
  const headers = sessions.signIn({ learnerId: learner.id, role: "learner" });
  const api = createReviewsApi({ sessions, learners, progress, contentGraph: createFakeContentGraph(fixture.graph), now: () => NOW });
  const learn = (id: StudyItemId) =>
    progress.record({ learnerId: learner.id, studyItemId: id, kind: "learn", passed: true, at: LEARNED });
  const get = (path: string, as: Headers = headers) => api.request(path, { headers: as });
  const post = (path: string, body: unknown, as: Headers = headers) =>
    api.request(path, { method: "POST", body: JSON.stringify(body), headers: new Headers([...as, ["content-type", "application/json"]]) });
  const raw = (path: string, body: string, type: string | null = "application/json") =>
    api.request(path, { method: "POST", body, headers: new Headers([...headers, ...(type ? [["content-type", type]] : [])] as [string, string][]) });
  const due = async () => parsed(DueResponse, await (await get("/due")).json());
  return { fixture, learner: learner.id as LearnerId, learners, progress, learn, get, post, raw, due, headers };
};

const grammarOf = (ids: N5Fixture["ids"]) => Object.values(ids.grammar)[0]!;

const answerFor = (prompt: ReviewPrompt, facet: ReviewPrompt["facets"][number]) => {
  const accepted = facet.answerData.accepted[0]!;
  return accepted.reading ?? accepted.written;
};

const submit = (prompt: ReviewPrompt, override: Partial<SubmitRequest> = {}): SubmitRequest => ({
  kind: "srs",
  hintsOpened: [],
  revealed: false,
  studyItemId: prompt.studyItemId,
  exampleId: prompt.exampleId,
  facets: prompt.facets.map((f) => ({ facet: f.facet, input: answerFor(prompt, f), attempts: [] })),
  ...override,
});

describe("the reviews API", () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    t = await setup();
  });

  it("refuses a request with no session", async () => {
    expect((await t.get("/due", new Headers())).status).toBe(401);
    expect((await t.post("/answer", {}, new Headers())).status).toBe(401);
  });

  describe("due Reviews", () => {
    it("lists nothing when nothing has been learned", async () => {
      expect((await t.due()).reviews).toEqual([]);
    });

    it("lists the Grammar Points due from progress, each as a cloze", async () => {
      const grammar = grammarOf(t.fixture.ids);
      await t.learn(grammar);
      const { reviews } = await t.due();
      expect(reviews.map((r) => r.studyItemId)).toEqual([grammar]);
      for (const review of reviews) {
        expect(review.facets.map((f) => f.facet)).toEqual(["cloze"]);
        const { before, target, after } = review.sentence;
        expect(before + target + after).toContain(target);
        expect(target).not.toBe("");
      }
    });

    it("keeps to one JLPT Level when asked, and to every level when the level is not one", async () => {
      const grammar = grammarOf(t.fixture.ids);
      await t.learn(grammar);
      const at = async (level: string) => parsed(DueResponse, await (await t.get(`/due?level=${level}`)).json()).reviews.map((r) => r.studyItemId);
      expect(await at("N5")).toEqual([grammar]);
      expect(await at("N4")).toEqual([]);
    });

    it("leaves out Study Items that are not due yet", async () => {
      const grammar = grammarOf(t.fixture.ids);
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar, kind: "learn", passed: true, at: NOW.toISOString() });
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar, kind: "srs", passed: true, at: NOW.toISOString() });
      expect((await t.due()).reviews).toEqual([]);
    });

    it("says when the next Review falls due, and null when none is scheduled later", async () => {
      expect((await t.due()).nextDue).toBeNull();
      const grammar = grammarOf(t.fixture.ids);
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar, kind: "learn", passed: true, at: NOW.toISOString() });
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar, kind: "srs", passed: true, at: NOW.toISOString() });
      const [item] = await t.progress.items(t.learner);
      expect(item!.due!.getTime()).toBeGreaterThan(NOW.getTime());
      expect((await t.due()).nextDue).toBe(item!.due!.toISOString());
    });

    it("leaves out a Study Item with no approved Example (Suspended)", async () => {
      const t2 = await setup((f) => {
        const id = grammarOf(f.ids);
        const exampleIds = new Set(f.graph.example.filter((e) => e.studyItemId === id).map((e) => e.id));
        f.graph.example = f.graph.example.filter((e) => !exampleIds.has(e.id));
      });
      await t2.learn(grammarOf(t2.fixture.ids));
      expect((await t2.due()).reviews).toEqual([]);
    });

    it("never asks a Word, even when one is due", async () => {
      await t.learn(t.fixture.ids.words["水"]!);
      expect((await t.due()).reviews).toEqual([]);
    });

    it("hands out no more than the Reviews the Learner chose for a day, and keeps the rest due", async () => {
      const [a, b, c] = Object.values(t.fixture.ids.grammar);
      for (const id of [a!, b!, c!]) await t.learn(id);
      await t.learners.changePreferences(t.learner, { reviewsPerDay: 2 });
      const first = await t.due();
      expect(first).toMatchObject({ reviews: [{}, {}], limitReached: false });
      for (const prompt of first.reviews) expect((await t.post("/answer", submit(prompt))).status).toBe(200);
      expect(await t.due()).toMatchObject({ reviews: [], limitReached: true });
      await t.learners.changePreferences(t.learner, { reviewsPerDay: null });
      expect(await t.due()).toMatchObject({ reviews: [{}], limitReached: false });
    });

    it("does not say the limit is reached when nothing waits", async () => {
      await t.learn(grammarOf(t.fixture.ids));
      await t.learners.changePreferences(t.learner, { reviewsPerDay: 1 });
      await t.post("/answer", submit((await t.due()).reviews[0]!));
      expect(await t.due()).toMatchObject({ reviews: [], limitReached: false });
    });

    it("does not spend the limit on a Word that cannot be asked", async () => {
      await t.learn(t.fixture.ids.words["水"]!);
      const grammar = grammarOf(t.fixture.ids);
      await t.learn(grammar);
      await t.learners.changePreferences(t.learner, { reviewsPerDay: 1 });
      expect((await t.due()).reviews.map((r) => r.studyItemId)).toEqual([grammar]);
    });

    it("rotates to a different approved Example each Review", async () => {
      const grammar = grammarOf(t.fixture.ids);
      await t.learn(grammar);
      const seen: string[] = [];
      for (let i = 0; i < 2; i++) {
        const [prompt] = (await t.due()).reviews;
        seen.push(prompt!.exampleId);
        const at = new Date(Date.parse(LEARNED) + (i + 1) * 3_600_000).toISOString();
        await t.progress.record({ learnerId: t.learner, studyItemId: grammar, kind: "srs", passed: false, at, exampleId: prompt!.exampleId });
      }
      expect(seen[0]).not.toBe(seen[1]);
    });

    it("sends the Learner's preferences", async () => {
      await t.learners.changePreferences(t.learner, { convertRomaji: false, explanations: "both" });
      expect((await t.due()).preferences).toEqual({ convertRomaji: false, explanations: "both" });
    });

    it("carries the Japanese Explanation of the Grammar Point", async () => {
      await t.learn(grammarOf(t.fixture.ids));
      const { reviews } = await t.due();
      expect(reviews.map((r) => r.japaneseExplanation)).toEqual([expect.any(String)]);
    });
  });

  describe("answering", () => {
    const first = async (id: StudyItemId) => {
      await t.learn(id);
      return (await t.due()).reviews[0]!;
    };

    it("re-grades, records a pass with every Review field, and returns the result", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const response = await t.post("/answer", submit(prompt, { hintsOpened: ["hint"], timeToAnswerMs: 4200, facets: [{ facet: "cloze", input: answerFor(prompt, prompt.facets[0]!), attempts: ["taberu"] }] }));
      const body = parsed(SubmitResponse, await response.json());
      expect(body.passed).toBe(true);
      const [, review] = await t.progress.log(t.learner, prompt.studyItemId);
      expect(review).toMatchObject({
        kind: "srs",
        passed: true,
        at: NOW.toISOString(),
        exampleId: prompt.exampleId,
        hintsOpened: ["hint"],
        revealed: false,
        timeToAnswerMs: 4200,
        attempts: [{ facet: "cloze", input: "taberu" }],
      });
      expect(review!.facets[0]).toMatchObject({ facet: "cloze", outcome: "pass", rawInput: answerFor(prompt, prompt.facets[0]!) });
      expect(review!.facets[0]!.matchedAnswerId).toBeDefined();
    });

    it("records a fail for a wrong answer", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const response = await t.post("/answer", submit(prompt, { facets: [{ facet: "cloze", input: "ちがう", attempts: [] }] }));
      expect(await response.json()).toMatchObject({ passed: false, facets: [{ facet: "cloze", outcome: "fail" }] });
      expect((await t.progress.log(t.learner, prompt.studyItemId)).at(-1)).toMatchObject({ passed: false });
    });

    it("never lets hints, the translation or the explanation change the grade", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const response = await t.post("/answer", submit(prompt, { hintsOpened: ["hint", "translation", "explanation"] }));
      expect(await response.json()).toMatchObject({ passed: true });
    });

    it("counts Show answer as a fail, even with the right input", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const response = await t.post("/answer", submit(prompt, { revealed: true }));
      expect(await response.json()).toMatchObject({ passed: false, facets: [{ outcome: "fail" }] });
      expect((await t.progress.log(t.learner, prompt.studyItemId)).at(-1)).toMatchObject({ revealed: true, passed: false });
    });

    it("records a revealed Review that has no input at all as a fail", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const response = await t.post("/answer", submit(prompt, { revealed: true, facets: [{ facet: "cloze", input: "", attempts: [] }] }));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ passed: false });
    });

    it("refuses to store an input that is not an answer, so there is nothing to undo or forge", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const response = await t.post("/answer", submit(prompt, { facets: [{ facet: "cloze", input: "taberu", attempts: [] }] }));
      expect(response.status).toBe(422);
      expect(await t.progress.log(t.learner, prompt.studyItemId)).toHaveLength(1);
    });

    it("refuses an answer for a Word: only Grammar Points are reviewed", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const id = t.fixture.ids.words["水"]!;
      await t.learn(id);
      expect((await t.post("/answer", submit(prompt, { studyItemId: id }))).status).toBe(404);
    });

    it("refuses an answer that grades a facet the Review does not ask", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const response = await t.post("/answer", { ...submit(prompt), facets: [{ facet: "reading", input: "しょく", attempts: [] }] });
      expect(response.status).toBe(400);
    });

    it("refuses an Example that is not the Study Item's, and a malformed body", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      expect((await t.post("/answer", submit(prompt, { exampleId: "nope" }))).status).toBe(404);
      expect((await t.post("/answer", { nonsense: true })).status).toBe(400);
      expect((await t.post("/answer", "not json at all")).status).toBe(400);
    });

    it("counts only the first answer of a session: a second scheduled answer is refused and stores nothing", async () => {
      const prompt = await first(grammarOf(t.fixture.ids));
      const wrong = submit(prompt, { facets: [{ facet: "cloze", input: "ちがう", attempts: [] }] });
      expect((await t.post("/answer", wrong)).status).toBe(200);
      expect((await t.post("/answer", submit(prompt))).status).toBe(409);
      expect(await t.progress.log(t.learner, prompt.studyItemId)).toHaveLength(2);
    });
  });

  describe("the mat", () => {
    const grammar = () => grammarOf(t.fixture.ids);
    const at = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
    const review = (passed: boolean, daysAgo: number) => t.progress.record({ learnerId: t.learner, studyItemId: grammar(), kind: "srs", passed, at: at(daysAgo) });
    const asked = async () => (await t.due()).reviews[0]!;
    const taking = (prompt: ReviewPrompt, taken: StudyItemId, override: Partial<SubmitRequest> = {}) =>
      submit(prompt, { facets: [{ facet: "cloze", input: "", attempts: [] }], taken, ...override });
    const other = (prompt: ReviewPrompt) => prompt.cards.find((c) => c.studyItemId !== prompt.studyItemId)!;

    it("lays the asked Grammar Point's card among others of its level", async () => {
      await t.learn(grammar());
      const { cards, studyItemId } = await asked();
      expect(cards.length).toBeGreaterThan(1);
      expect(cards.filter((c) => c.studyItemId === studyItemId)).toHaveLength(1);
      const all: string[] = Object.values(t.fixture.ids.grammar);
      for (const card of cards) expect(all).toContain(card.studyItemId);
    });

    it("lays the same mat when the session is loaded again", async () => {
      await t.learn(grammar());
      expect((await asked()).cards).toEqual((await asked()).cards);
    });

    it("falls back to N5 cards for a Grammar Point with no level", async () => {
      await t.learn(grammar());
      t.fixture.graph.levelCandidate = t.fixture.graph.levelCandidate.filter((l) => l.studyItemId !== grammar());
      expect((await asked()).cards.length).toBeGreaterThan(1);
    });

    it("is answered by tapping while Learning or Relearning, and by typing once Young", async () => {
      await t.learn(grammar());
      expect((await asked()).answer).toBe("tap");
      await review(true, 4.5);
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar(), kind: "srs", passed: true, at: at(4) });
      const young = await t.progress.item(t.learner, grammar());
      expect(young.mastery).toBe("young");
      const again = parsed(DueResponse, await (await t.get(`/wrap-up/${grammar()}`)).json()).reviews[0]!;
      expect(again.answer).toBe("type");
      await review(false, 1);
      expect((await t.progress.item(t.learner, grammar())).mastery).toBe("relearning");
      expect((await asked()).answer).toBe("tap");
    });

    it("passes the right card and records it as tapped", async () => {
      await t.learn(grammar());
      const prompt = await asked();
      const response = await t.post("/answer", taking(prompt, prompt.studyItemId));
      expect(parsed(SubmitResponse, await response.json())).toEqual({ passed: true, facets: [{ facet: "cloze", outcome: "pass" }] });
      const { pattern } = prompt.cards.find((c) => c.studyItemId === prompt.studyItemId)!;
      expect((await t.progress.log(t.learner, grammar())).at(-1)).toMatchObject({ passed: true, answeredBy: "tap", facets: [{ rawInput: pattern, normalisedInput: pattern, outcome: "pass" }] });
    });

    it("fails another card and records which one was taken", async () => {
      await t.learn(grammar());
      const prompt = await asked();
      const response = await t.post("/answer", taking(prompt, other(prompt).studyItemId));
      expect(await response.json()).toMatchObject({ passed: false, facets: [{ outcome: "fail" }] });
      expect((await t.progress.log(t.learner, grammar())).at(-1)).toMatchObject({ passed: false, answeredBy: "tap", facets: [{ rawInput: other(prompt).pattern }] });
    });

    it("records a typed answer as typed, and a revealed one as neither", async () => {
      await t.learn(grammar());
      const prompt = await asked();
      await t.post("/answer", submit(prompt, { kind: "wrap-up" }));
      expect((await t.progress.log(t.learner, grammar())).at(-1)!.answeredBy).toBe("type");
      await t.post("/answer", submit(prompt, { kind: "wrap-up", revealed: true }));
      expect((await t.progress.log(t.learner, grammar())).at(-1)!.answeredBy).toBeUndefined();
    });

    it("refuses a tap for a scheduled Review of a Young Grammar Point, and stores nothing", async () => {
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar(), kind: "learn", passed: true, at: at(60) });
      await review(true, 59);
      const prompt = await asked();
      expect(prompt.answer).toBe("type");
      expect((await t.post("/answer", taking(prompt, prompt.studyItemId))).status).toBe(422);
      expect(await t.progress.log(t.learner, grammar())).toHaveLength(2);
    });

    it("refuses a card that is not a Grammar Point", async () => {
      await t.learn(grammar());
      const prompt = await asked();
      for (const id of ["00000000-0000-4000-8000-000000000000" as StudyItemId, t.fixture.ids.words["水"]!]) {
        expect((await t.post("/answer", taking(prompt, id))).status).toBe(404);
      }
      expect(await t.progress.log(t.learner, grammar())).toHaveLength(1);
    });

    it("refuses a taken card that comes with a typed input or a reveal", async () => {
      await t.learn(grammar());
      const prompt = await asked();
      expect((await t.post("/answer", { ...submit(prompt), taken: prompt.studyItemId })).status).toBe(400);
      expect((await t.post("/answer", taking(prompt, prompt.studyItemId, { revealed: true }))).status).toBe(400);
      expect((await t.post("/answer", { ...taking(prompt, prompt.studyItemId), taken: "nope" })).status).toBe(400);
    });
  });

  describe("Wrap-Up", () => {
    const grammar = () => grammarOf(t.fixture.ids);
    const wrapUp = async (asked: string[]) => {
      const query = new URLSearchParams(asked.map((a) => ["asked", a]));
      return t.get(`/wrap-up/${grammar()}?${query}`);
    };

    it("asks a miss again through a different Example than the one missed", async () => {
      await t.learn(grammar());
      const missed = (await t.due()).reviews[0]!;
      const body = parsed(DueResponse, await (await wrapUp([missed.exampleId])).json());
      expect(body.reviews).toHaveLength(1);
      expect(body.reviews[0]!.studyItemId).toBe(grammar());
      expect(body.reviews[0]!.exampleId).not.toBe(missed.exampleId);
      expect(body.preferences).toEqual({ convertRomaji: true, explanations: "english" });
    });

    it("moves on to an Example not asked yet, and when all were asked to any but the latest", async () => {
      const [first, second] = t.fixture.graph.example.filter((e) => e.studyItemId === grammar()).map((e) => e.id);
      const exampleOf = async (asked: string[]) => parsed(DueResponse, await (await wrapUp(asked)).json()).reviews[0]!.exampleId;
      expect(await exampleOf([])).toBe(first);
      expect(await exampleOf([first!])).toBe(second);
      expect(await exampleOf([first!, second!])).toBe(first);
    });

    it("asks the same Example again when the Study Item has only one", async () => {
      const t2 = await setup((f) => {
        const id = grammarOf(f.ids);
        const [keep] = f.graph.example.filter((e) => e.studyItemId === id);
        f.graph.example = f.graph.example.filter((e) => e.studyItemId !== id || e.id === keep!.id);
      });
      const only = t2.fixture.graph.example.find((e) => e.studyItemId === grammarOf(t2.fixture.ids))!.id;
      const response = await t2.get(`/wrap-up/${grammarOf(t2.fixture.ids)}?asked=${only}`);
      expect(parsed(DueResponse, await response.json()).reviews[0]!.exampleId).toBe(only);
    });

    it("records the re-ask as a wrap-up Review that neither changes the schedule nor Mastery", async () => {
      await t.learn(grammar());
      const missed = (await t.due()).reviews[0]!;
      await t.post("/answer", submit(missed, { facets: [{ facet: "cloze", input: "ちがう", attempts: [] }] }));
      const before = await t.progress.item(t.learner, grammar());
      const again = parsed(DueResponse, await (await wrapUp([missed.exampleId])).json()).reviews[0]!;
      const response = await t.post("/answer", submit(again, { kind: "wrap-up" }));
      expect(await response.json()).toMatchObject({ passed: true });
      expect((await t.progress.log(t.learner, grammar())).at(-1)).toMatchObject({ kind: "wrap-up", passed: true, exampleId: again.exampleId });
      expect(await t.progress.item(t.learner, grammar())).toEqual(before);
    });

    it("does not need the Study Item to be due, and refuses an unknown Study Item", async () => {
      expect((await wrapUp([])).status).toBe(200);
      expect((await t.get("/wrap-up/not-an-id")).status).toBe(400);
      expect((await t.get("/wrap-up/00000000-0000-4000-8000-000000000000")).status).toBe(404);
    });

    it("refuses a Word, which is never asked", async () => {
      expect((await t.get(`/wrap-up/${t.fixture.ids.words["水"]!}`)).status).toBe(404);
    });
  });

  describe("Ghosts", () => {
    const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
    const grammar = () => grammarOf(t.fixture.ids);
    const miss = async (hours: number, passed = false) => {
      await t.learn(grammar());
      const exampleId = (await t.due()).reviews[0]!.exampleId;
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar(), kind: "srs", passed, at: hoursAgo(hours), exampleId });
      return exampleId;
    };
    const ghosts = async () => parsed(DueResponse, await (await t.get("/ghosts")).json()).reviews;

    it("re-tests the exact Example that was missed, in a later session", async () => {
      const exampleId = await miss(2);
      const [ghost] = await ghosts();
      expect(ghost).toMatchObject({ studyItemId: grammar(), exampleId });
    });

    it("waits until the session that missed it is over, and is short-lived", async () => {
      await miss(0.5);
      expect(await ghosts()).toEqual([]);
      const t2 = await setup();
      await t2.learn(grammar());
      await t2.progress.record({ learnerId: t2.learner, studyItemId: grammar(), kind: "srs", passed: false, at: hoursAgo(72), exampleId: "x" });
      expect(parsed(DueResponse, await (await t2.get("/ghosts")).json()).reviews).toEqual([]);
    });

    it("raises nothing for a pass, and nothing once the Ghost has been answered", async () => {
      await miss(2, true);
      expect(await ghosts()).toEqual([]);
      const t2 = await setup();
      t = t2;
      const exampleId = await miss(3);
      await t.progress.record({ learnerId: t.learner, studyItemId: grammar(), kind: "ghost", passed: false, at: hoursAgo(1), exampleId });
      expect(await ghosts()).toEqual([]);
    });

    it("records an answer as a ghost Review that leaves the schedule and Mastery alone", async () => {
      await miss(2);
      const before = await t.progress.item(t.learner, grammar());
      const [ghost] = await ghosts();
      const response = await t.post("/answer", submit(ghost!, { kind: "ghost" }));
      expect(await response.json()).toMatchObject({ passed: true });
      expect((await t.progress.log(t.learner, grammar())).at(-1)).toMatchObject({ kind: "ghost", passed: true, exampleId: ghost!.exampleId });
      expect(await t.progress.item(t.learner, grammar())).toEqual(before);
      expect(await ghosts()).toEqual([]);
    });

    it("leaves out a Ghost whose Example is no longer approved", async () => {
      await miss(2);
      t.fixture.graph.example = t.fixture.graph.example.filter((e) => e.studyItemId !== grammar());
      expect(await ghosts()).toEqual([]);
    });

    it("refuses a request with no session", async () => {
      expect((await t.get("/ghosts", new Headers())).status).toBe(401);
      expect((await t.get(`/wrap-up/${grammar()}`, new Headers())).status).toBe(401);
    });
  });
});

describe("strict input", () => {
  let t: Awaited<ReturnType<typeof setup>>;
  let prompt: ReviewPrompt;
  beforeEach(async () => {
    t = await setup();
    await t.learn(grammarOf(t.fixture.ids));
    prompt = (await t.due()).reviews[0]!;
  });
  const ok = (override: Partial<SubmitRequest> = {}) => submit(prompt, override);
  const facet = (extra: object) => [{ facet: "cloze", input: "みず", attempts: [], ...extra }];
  const stored = async () => (await t.progress.log(t.learner, prompt.studyItemId)).length;

  describe("query", () => {
    it.each(["/due?level=N9", "/due?level=n5", "/due?level=", "/due?level=N5&level=N4", "/due?limit=5", "/due?level=N5&other=1"])("refuses %s", async (path) => {
      const response = await t.get(path);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ message: expect.any(String) });
    });

    it("refuses any query on /ghosts", async () => {
      expect((await t.get("/ghosts?level=N5")).status).toBe(400);
      expect((await t.get("/ghosts")).status).toBe(200);
    });

    it("refuses a Wrap-Up query with an unknown key, a blank asked, or too many asked", async () => {
      const id = grammarOf(t.fixture.ids);
      const tooMany = Array.from({ length: 51 }, (_, i) => `asked=e${i}`).join("&");
      for (const query of ["other=1", "asked=", `asked=${"x".repeat(65)}`, tooMany]) expect((await t.get(`/wrap-up/${id}?${query}`)).status, query).toBe(400);
      expect((await t.get(`/wrap-up/${id}?asked=a&asked=b`)).status).toBe(200);
    });

    it("refuses a Wrap-Up Study Item id that is not an id, and 404s one that is not there", async () => {
      expect((await t.get("/wrap-up/not-an-id")).status).toBe(400);
      expect((await t.get("/wrap-up/00000000-0000-4000-8000-000000000000")).status).toBe(404);
    });
  });

  describe("answer body", () => {
    it("refuses a body that is not JSON content", async () => {
      const body = JSON.stringify(ok());
      expect((await t.raw("/answer", body, "text/plain")).status).toBe(415);
      expect((await t.raw("/answer", body, null)).status).toBe(415);
      expect((await t.raw("/answer", body, "application/json; charset=utf-8")).status).toBe(200);
    });

    it("refuses a body that is too large, before reading it as an answer", async () => {
      const response = await t.raw("/answer", JSON.stringify(ok({ facets: facet({ input: "x".repeat(9000) }) as SubmitRequest["facets"] })));
      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({ message: expect.any(String) });
    });

    it("refuses invalid JSON and a body that is not an object", async () => {
      for (const body of ["", "{", "null", "[]", '"x"']) expect((await t.raw("/answer", body)).status, body).toBe(400);
    });

    const bad: [string, object][] = [
      ["an unknown key", { extra: 1 }],
      ["an unknown key in a facet", { facets: facet({ extra: 1 }) }],
      ["no kind", { kind: undefined }],
      ["an unknown kind", { kind: "cram" }],
      ["no revealed", { revealed: undefined }],
      ["no hintsOpened", { hintsOpened: undefined }],
      ["no attempts", { facets: [{ facet: "cloze", input: "みず" }] }],
      ["a study item that is not an id", { studyItemId: "nope" }],
      ["an empty example id", { exampleId: "" }],
      ["an example id that is too long", { exampleId: "e".repeat(65) }],
      ["no facets", { facets: [] }],
      ["two facets", { facets: [...facet({}), ...facet({})] }],
      ["a blank input that is not revealed", { facets: facet({ input: "" }) }],
      ["a whitespace input that is not revealed", { facets: facet({ input: "  " }) }],
      ["an input that is too long", { facets: facet({ input: "あ".repeat(201) }) }],
      ["a blank attempt", { facets: facet({ attempts: [""] }) }],
      ["a whitespace attempt", { facets: facet({ attempts: [" "] }) }],
      ["an attempt that is too long", { facets: facet({ attempts: ["あ".repeat(201)] }) }],
      ["too many attempts", { facets: facet({ attempts: Array.from({ length: 51 }, () => "a") }) }],
      ["an unknown hint", { hintsOpened: ["answer"] }],
      ["a repeated hint", { hintsOpened: ["hint", "hint"] }],
      ["more hints than there are", { hintsOpened: ["hint", "translation", "explanation", "hint"] }],
      ["a negative time", { timeToAnswerMs: -1 }],
      ["a fractional time", { timeToAnswerMs: 1.5 }],
      ["a time over a day", { timeToAnswerMs: 86_400_001 }],
      ["a revealed that is not a boolean", { revealed: "false" }],
    ];
    it.each(bad)("refuses %s and stores nothing", async (_, override) => {
      const response = await t.post("/answer", { ...ok(), ...override });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ message: expect.any(String) });
      expect(await stored()).toBe(1);
    });

    it("lets a revealed answer have no typed input", async () => {
      expect((await t.post("/answer", ok({ revealed: true, facets: facet({ input: "" }) as SubmitRequest["facets"] }))).status).toBe(200);
    });
  });
});
