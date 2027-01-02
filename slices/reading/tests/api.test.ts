import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthGuards, createFakeSessionResolver } from "@ibbun/auth";
import { SAMPLE_STORIES } from "@ibbun/content-graph";
import { createFakeContentGraph, emptyGraph, type Graph, type Token } from "@ibbun/content-graph/testing";
import { createFakeJobs } from "@ibbun/jobs";
import { createFakeLearners } from "@ibbun/learner/testing";
import { createFakeClearedLevels, createFakeComprehensionMarks, createFakeLookups, createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { StudyItemId } from "@ibbun/shared";
import { MAX_BODY_BYTES } from "../server/input.ts";
import { createReadingApi } from "../server/reading-api.ts";

const studyItemId = (id: string): StudyItemId => {
  const parsed = StudyItemId.safeParse(id);
  if (!parsed.success) throw new Error(`not a StudyItemId: ${id}`);
  return parsed.data;
};
const ID = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const PASSAGE = ID(100);
const DRAFT_PASSAGE = ID(101);
const TABERU = ID(10);
const MIRU = ID(11);
const BATCH_POINT = ID(12);
const EARLIER_POINT = ID(13);
const life = { approval: "approved" as const, retired: false, provenanceId: ID(1) };

const token = (surface: string, reading: string, start: number): Token => ({
  surface, reading, lemma: surface, partOfSpeech: [], conjugationForm: null, start, end: start + surface.length,
});

const buildGraph = (): Graph => {
  const graph = emptyGraph();
  graph.sentence.push(
    { id: ID(2), text: "パンを食べる。", translationEn: "I eat bread.", tokens: [token("パン", "パン", 0), token("を", "ヲ", 2), token("食べる", "タベル", 3), token("。", "。", 6)], unlevelledWordCount: 0, ...life },
    { id: ID(3), text: "本を見る。", translationEn: null, tokens: [token("本", "ホン", 0), token("を", "ヲ", 1), token("見る", "ミル", 2), token("。", "。", 4)], unlevelledWordCount: 0, ...life },
  );
  const word = (id: string, form: string, reading: string, gloss: string, level: "N5" | "N4", n: number) => {
    graph.word.push({ id, priorityTags: [], usuallyKana: false, ...life });
    graph.levelCandidate.push({ id: ID(n + 3), studyItemId: id, level, kind: "list", ...life });
    graph.wordForm.push({ id: ID(n), wordId: id, position: 0, text: form, ...life });
    graph.wordReading.push({ id: ID(n + 1), wordId: id, position: 0, text: reading, pitchAccent: null, ...life });
    graph.wordSense.push({ id: ID(n + 2), wordId: id, position: 0, partsOfSpeech: ["v1"], glosses: [gloss, "to devour"], ...life });
  };
  word(TABERU, "食べる", "たべる", "to eat", "N5", 20);
  word(MIRU, "見る", "みる", "to see", "N4", 30);
  const point = (id: string, title: string, meaning: string) => {
    graph.studyItem.push({ id, type: "grammar_point", ...life });
    graph.grammarPoint.push({ studyItemId: id, title, forms: [], formation: ["noun + を + verb"], register: "neutral", meaning, notes: null, matcherRule: null });
  };
  point(BATCH_POINT, "〜を食べる", "eating something");
  point(EARLIER_POINT, "〜を", "marks the object");
  graph.sentenceUsesWord.push(
    { id: ID(40), sentenceId: ID(2), wordId: TABERU, formId: null, readingId: null, senseId: null, spanStart: 3, spanEnd: 6, ...life },
    { id: ID(41), sentenceId: ID(3), wordId: MIRU, formId: null, readingId: null, senseId: null, spanStart: 2, spanEnd: 4, ...life },
  );
  graph.sentenceDemonstratesGrammar.push(
    { id: ID(42), sentenceId: ID(2), grammarPointId: BATCH_POINT, spanStart: 2, spanEnd: 6, ...life },
    { id: ID(43), sentenceId: ID(3), grammarPointId: EARLIER_POINT, spanStart: 1, spanEnd: 2, ...life },
  );
  graph.readingPassage.push(
    { id: PASSAGE, title: "朝ごはん", form: "prose", comprehensionQuestions: [], ...life },
    { id: DRAFT_PASSAGE, title: "下書き", form: "prose", comprehensionQuestions: [], ...life, approval: "draft" },
  );
  graph.passageContainsSentence.push(
    { id: ID(50), passageId: PASSAGE, sentenceId: ID(2), position: 0, speaker: null, ...life },
    { id: ID(51), passageId: PASSAGE, sentenceId: ID(3), position: 1, speaker: null, ...life },
  );
  return graph;
};

const setup = async (graph: Graph = buildGraph()) => {
  const sessions = createFakeSessionResolver();
  const learners = createFakeLearners();
  const progress = createFakeProgress();
  const texts = createFakeTexts();
  const lookups = createFakeLookups();
  const comprehensionMarks = createFakeComprehensionMarks();
  const jobs = createFakeJobs();
  const learner = await learners.add({ email: "a@example.com" });
  const headers = sessions.signIn({ learnerId: learner.id, role: "learner" });
  const app = createReadingApi({
    contentGraph: createFakeContentGraph(graph),
    progress, texts, lookups, comprehensionMarks, learners,
    clearedLevels: createFakeClearedLevels(),
    guards: createAuthGuards(sessions),
    now: () => new Date("2026-03-01T10:00:00Z"),
    practice: { jobs, newId: () => ID(999), sleep: async () => {}, config: { dailyLimit: 5, waitMs: 0, pollMs: 1 } },
  });
  const get = (path: string, h: Headers = headers) => app.request(path, { headers: h });
  const post = (path: string, body: unknown, h: Headers = headers) =>
    app.request(path, { method: "POST", headers: new Headers([...h, ["content-type", "application/json"]]), body: JSON.stringify(body) });
  const batchText = (episode: number, level: "N5" | "N4" | "unlevelled", passageId: string, at = "2026-02-01T10:00:00Z") =>
    texts.record({ kind: "batch", learnerId: learner.id, passageId, at, level, episode, studyItemIds: [BATCH_POINT], episodeSummary: "", cast: ["たろう"] });
  return { app, jobs, sessions, learner, learners, progress, texts, lookups, comprehensionMarks, headers, get, post, batchText };
};

const furiganaOf = (view: { sentences: { runs: { text: string; reading: string | null }[] }[] }) =>
  view.sentences.map((s) => s.runs.filter((r) => r.reading).map((r) => r.reading));

describe("reading API", () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    t = await setup();
  });

  it("refuses a request without a session", async () => {
    expect((await t.get("/episodes", new Headers())).status).toBe(401);
    expect((await t.post("/lookups", {}, new Headers())).status).toBe(401);
    expect((await t.post(`/batch-texts/${ID(1)}/read`, {}, new Headers())).status).toBe(401);
  });

  it("mounts Practice Texts behind the same session guard", async () => {
    expect((await t.get("/practice/options", new Headers())).status).toBe(401);
    expect((await t.get("/practice/options")).status).toBe(200);
  });

  describe("strict input", () => {
    const withBody = (path: string, init: { contentType?: string; body: string }) =>
      t.app.request(path, { method: "POST", headers: new Headers([...t.headers, ...(init.contentType ? [["content-type", init.contentType]] : [])] as [string, string][]), body: init.body });
    const lookup = JSON.stringify({ kind: "word", targetId: TABERU, passageId: PASSAGE });

    it.each(["batch-texts", "passages"])("answers 400, not 404, when the id of /%s/:id is not a UUID", async (route) => {
      for (const id of ["nope", "1", `${PASSAGE}x`, "%20"]) expect((await t.get(`/${route}/${id}`)).status).toBe(400);
    });

    it("answers 400 for a malformed id on read and for any query on a route that takes none", async () => {
      expect((await t.post("/batch-texts/nope/read", {})).status).toBe(400);
      expect((await t.get(`/passages/${PASSAGE}?level=N5`)).status).toBe(400);
      expect((await t.get(`/batch-texts/${ID(999)}?x=1`)).status).toBe(400);
      expect((await t.post("/lookups?x=1", JSON.parse(lookup))).status).toBe(400);
    });

    it("answers 400 for a lookup with an unknown key, a missing key, a bad id, or text that is not JSON", async () => {
      expect((await t.post("/lookups", { kind: "word", targetId: TABERU, passageId: PASSAGE, extra: 1 })).status).toBe(400);
      expect((await t.post("/lookups", { kind: "word", targetId: TABERU })).status).toBe(400);
      expect((await t.post("/lookups", { kind: "word", targetId: "x", passageId: PASSAGE })).status).toBe(400);
      expect((await withBody("/lookups", { contentType: "application/json", body: "{" })).status).toBe(400);
      expect(await t.lookups.list(t.learner.id)).toEqual([]);
    });

    it("answers 415 for a body that is not application/json, and accepts a charset", async () => {
      expect((await withBody("/lookups", { contentType: "text/plain", body: lookup })).status).toBe(415);
      expect((await withBody("/lookups", { body: lookup })).status).toBe(415);
      expect((await withBody("/lookups", { contentType: "application/jsonx", body: lookup })).status).toBe(415);
      expect((await withBody("/lookups", { contentType: "application/json; charset=utf-8", body: lookup })).status).toBe(200);
    });

    it("answers 413 for a body over the limit, whether or not it declares its length", async () => {
      const big = JSON.stringify({ kind: "word", targetId: TABERU, passageId: PASSAGE, pad: "x".repeat(MAX_BODY_BYTES) });
      expect((await withBody("/lookups", { contentType: "application/json", body: big })).status).toBe(413);
      const res = await t.app.request("/lookups", {
        method: "POST",
        headers: new Headers([...t.headers, ["content-type", "application/json"], ["content-length", String(big.length)]]),
        body: big,
      });
      expect(res.status).toBe(413);
    });

    it("answers 400 for a body on Mark read that is not an empty object", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      expect((await t.post(`/batch-texts/${text.id}/read`, { read: true })).status).toBe(400);
      expect((await t.post(`/batch-texts/${text.id}/read`, {})).status).toBe(200);
    });

    it("answers every rejection in the one shape { message }", async () => {
      expect(await (await t.get("/episodes?level=N9")).json()).toEqual({ message: expect.any(String) });
      expect(await (await t.get("/passages/nope")).json()).toEqual({ message: expect.any(String) });
      expect(await (await t.post("/lookups", {})).json()).toEqual({ message: expect.any(String) });
    });
  });

  describe("story words", () => {
    const themeWords = [
      { text: "パンを", reading: "ぱんを", meaning: "bread" },
      { text: "べる", reading: "べる", meaning: "starts inside a token" },
      { text: "灯台", reading: "とうだい", meaning: "not in the text" },
    ];
    const story = { worldId: "time-loop", worldDescription: "a day repeats", placeId: "station", shapeId: "choice", themeWords, names: [{ text: "陽翔", reading: "はると" }] };

    const viewOf = async () => {
      const graph = buildGraph();
      Object.assign(graph.sentence[1]!, { text: "陽翔を見る。", tokens: [token("陽", "ヨウ", 0), token("翔", "ショウ", 1), token("を", "ヲ", 2), token("見る", "ミル", 3), token("。", "。", 5)] });
      Object.assign(graph.sentenceUsesWord[1]!, { spanStart: 3, spanEnd: 5 });
      Object.assign(graph.sentenceDemonstratesGrammar[1]!, { spanStart: 1, spanEnd: 3 });
      const own = await setup(graph);
      await own.learners.changePreferences(own.learner.id, { furigana: "off" });
      const text = await own.texts.record({ kind: "batch", learnerId: own.learner.id, passageId: PASSAGE, at: "2026-02-01T10:00:00Z", level: "N5", episode: 1, studyItemIds: [BATCH_POINT], episodeSummary: "", cast: ["陽翔"], story });
      return (await own.get(`/batch-texts/${text.id}`)).json();
    };

    it("joins a split name into one run with the story's reading, even with furigana off, and keeps the overlapping Grammar Point", async () => {
      const [, second] = (await viewOf()).sentences;
      expect(second.runs.map((r: { text: string }) => r.text)).toEqual(["陽翔", "を", "見る", "。"]);
      expect(second.runs[0]).toMatchObject({ reading: "はると", story: { reading: "はると", meaning: null }, grammar: { id: EARLIER_POINT } });
    });

    it("leaves a verb form alone when it is written like a theme word", async () => {
      const graph = buildGraph();
      Object.assign(graph.sentence[1]!.tokens[2]!, { partOfSpeech: ["動詞"] });
      const own = await setup(graph);
      const text = await own.texts.record({ kind: "batch", learnerId: own.learner.id, passageId: PASSAGE, at: "2026-02-01T10:00:00Z", level: "N5", episode: 1, studyItemIds: [BATCH_POINT], episodeSummary: "", cast: ["x"], story: { ...story, themeWords: [{ text: "見る", reading: "みる", meaning: "a look" }], names: [] } });
      const [, second] = (await (await own.get(`/batch-texts/${text.id}`)).json()).sentences;
      expect(second.runs[2]).toMatchObject({ text: "見る", story: null, wordId: MIRU });
    });

    it("joins only whole tokens, and gives a theme word its meaning", async () => {
      const [first] = (await viewOf()).sentences;
      expect(first.runs.map((r: { text: string }) => r.text)).toEqual(["パンを", "食べる", "。"]);
      expect(first.runs[0]).toMatchObject({ reading: null, story: { reading: "ぱんを", meaning: "bread" }, grammar: { id: BATCH_POINT } });
    });
  });

  describe("episodes", () => {
    it("lists Unread texts first, oldest first, each with its level", async () => {
      const later = await t.batchText(2, "N5", PASSAGE, "2026-02-03T10:00:00Z");
      const first = await t.batchText(1, "N4", PASSAGE, "2026-02-01T10:00:00Z");
      const body = await (await t.get("/episodes")).json();
      expect(body.unread).toEqual([
        { id: first.id, episode: 1, title: "朝ごはん", at: "2026-02-01T10:00:00.000Z", level: "N4" },
        { id: later.id, episode: 2, title: "朝ごはん", at: "2026-02-03T10:00:00.000Z", level: "N5" },
      ]);
      expect(body.levels).toEqual([]);
    });

    it("leads with how the oldest Unread text opens, its first two Sentences", async () => {
      expect((await (await t.get("/episodes")).json()).lead).toBeNull();
      await t.batchText(2, "N5", PASSAGE, "2026-02-03T10:00:00Z");
      await t.batchText(1, "N4", PASSAGE, "2026-02-01T10:00:00Z");
      const { lead } = await (await t.get("/episodes")).json();
      expect(lead).toEqual({ opening: "パンを食べる。本を見る。" });
    });

    it("leads with nothing once every text is read", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      await t.texts.markRead(t.learner.id, text.id, new Date());
      expect((await (await t.get("/episodes")).json()).lead).toBeNull();
    });

    it("moves a text that was read to its level's earlier episodes, easiest level first and episodes in order", async () => {
      const second = await t.batchText(2, "N5", PASSAGE);
      const first = await t.batchText(1, "N5", PASSAGE);
      const unlevelled = await t.batchText(1, "unlevelled", PASSAGE);
      const n4 = await t.batchText(1, "N4", PASSAGE);
      for (const text of [second, first, unlevelled, n4]) await t.texts.markRead(t.learner.id, text.id, new Date("2026-02-10T10:00:00Z"));
      const body = await (await t.get("/episodes")).json();
      expect(body.unread).toEqual([]);
      expect(body.levels.map((l: { level: string }) => l.level)).toEqual(["N5", "N4", "unlevelled"]);
      expect(body.levels[0].episodes.map((e: { episode: number }) => e.episode)).toEqual([1, 2]);
      expect(body.levels[0].episodes[0]).toMatchObject({ title: "朝ごはん", at: "2026-02-01T10:00:00.000Z" });
      expect(body.levels[1].episodes[0].id).toBe(n4.id);
      expect(body.levels[2].episodes[0].id).toBe(unlevelled.id);
    });

    it("keeps to one JLPT Level when asked, in both lists, and to every level when the level is not one", async () => {
      await t.batchText(1, "N5", PASSAGE);
      const read = await t.batchText(1, "N4", PASSAGE);
      await t.texts.markRead(t.learner.id, read.id, new Date());
      const body = async (level: string) => (await t.get(`/episodes?level=${level}`)).json();
      expect(await body("N4")).toMatchObject({ unread: [], levels: [{ level: "N4" }] });
      expect((await body("N5")).unread).toHaveLength(1);
      expect(await body("N1")).toEqual({ lead: null, unread: [], levels: [], stories: "on", samples: [] });
    });

    it.each(["N9", "n5", "", " N5", "N5 "])("answers 400 for the level %j instead of listing every level", async (level) => {
      await t.batchText(1, "N5", PASSAGE);
      const res = await t.get(`/episodes?level=${encodeURIComponent(level)}`);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ message: expect.any(String) });
    });

    it("answers 400 for a repeated level and for a query key it does not know", async () => {
      expect((await t.get("/episodes?level=N5&level=N4")).status).toBe(400);
      expect((await t.get("/episodes?lvl=N5")).status).toBe(400);
      expect((await t.get("/episodes?level=N5&extra=1")).status).toBe(400);
    });

    it("leaves out a Batch Text whose passage is not approved yet", async () => {
      await t.batchText(1, "N5", DRAFT_PASSAGE);
      expect(await (await t.get("/episodes")).json()).toEqual({ lead: null, unread: [], levels: [], stories: "on", samples: [] });
    });

    it("says on the showcase whether this Learner gets stories", async () => {
      vi.stubEnv("SHOWCASE", "1");
      const guest = await t.learners.add({ email: "guest@example.com", guest: true });
      const asGuest = t.sessions.signIn({ learnerId: guest.id, role: "learner" });
      const seen = async () => [await (await t.get("/episodes")).json(), await (await t.get("/episodes", asGuest)).json()].map(({ stories }) => stories);
      expect(await seen()).toEqual(["off", "off"]);
      vi.stubEnv("SHOWCASE_STORIES", "1");
      expect(await seen()).toEqual(["on", "account"]);
      vi.unstubAllEnvs();
    });

    describe("sample stories", () => {
      const [CAT, RAIN] = SAMPLE_STORIES.passageIds;
      const showcase = async () => {
        vi.stubEnv("SHOWCASE", "1");
        vi.stubEnv("SHOWCASE_STORIES", "1");
        const graph = buildGraph();
        graph.readingPassage.push(...[{ id: CAT, title: "ねこの手紙" }, { id: RAIN, title: "雨の日のかさ" }].map((p) => ({ ...p, form: "prose" as const, comprehensionQuestions: [], ...life })));
        graph.passageContainsSentence.push({ id: ID(60), passageId: CAT, sentenceId: ID(2), position: 0, speaker: null, ...life });
        const own = await setup(graph);
        const guest = async (email: string) => {
          const { id } = await own.learners.add({ email, guest: true });
          return { id, headers: own.sessions.signIn({ learnerId: id, role: "learner" }) };
        };
        const samples = async (headers?: Headers, query = "") => (await (await own.get(`/episodes${query}`, headers)).json()).samples;
        return { ...own, guest, samples };
      };
      const BOTH = [{ id: CAT, title: "ねこの手紙", level: "N5" }, { id: RAIN, title: "雨の日のかさ", level: "N5" }];
      afterEach(() => vi.unstubAllEnvs());

      it("lists both to a guest, whether or not stories are switched on, and none to an account", async () => {
        const own = await showcase();
        const { headers } = await own.guest("g@example.com");
        expect(await own.samples(headers)).toEqual(BOTH);
        expect(await own.samples()).toEqual([]);
        vi.stubEnv("SHOWCASE_STORIES", "0");
        expect(await own.samples(headers)).toEqual(BOTH);
        vi.stubEnv("SHOWCASE", "0");
        expect(await own.samples(headers)).toEqual([]);
      });

      it("keeps to the level asked for", async () => {
        const own = await showcase();
        const { headers } = await own.guest("g@example.com");
        expect(await own.samples(headers, "?level=N5")).toEqual(BOTH);
        expect(await own.samples(headers, "?level=N4")).toEqual([]);
      });

      it("lists none that are not loaded", async () => {
        await showcase();
        const guest = await t.learners.add({ email: "g@example.com", guest: true });
        const body = await (await t.get("/episodes", t.sessions.signIn({ learnerId: guest.id, role: "learner" }))).json();
        expect(body).toEqual({ lead: null, unread: [], levels: [], stories: "account", samples: [] });
      });

      it("opens one for a guest with furigana for its level, looks up a Word in it, and asks for no text and no job", async () => {
        const own = await showcase();
        const { id, headers } = await own.guest("g@example.com");
        const view = await (await own.get(`/passages/${CAT}`, headers)).json();
        expect(view).toMatchObject({ batchTextId: null, title: "ねこの手紙" });
        expect(furiganaOf(view)).toEqual([["たべる"]]);
        expect(await (await own.post("/lookups", { kind: "word", targetId: TABERU, passageId: CAT }, headers)).json()).toMatchObject({ label: "食べる" });
        expect(await own.texts.batchTexts(id)).toEqual([]);
        expect(own.jobs.pending()).toEqual([]);
      });
    });

    it("shows a Learner only their own Batch Texts", async () => {
      await t.batchText(1, "N5", PASSAGE);
      const other = await t.learners.add({ email: "b@example.com" });
      await t.texts.record({ kind: "batch", learnerId: other.id, passageId: PASSAGE, at: "2026-02-03T10:00:00Z", level: "N4", episode: 1, studyItemIds: [BATCH_POINT], episodeSummary: "", cast: ["x"] });
      const body = await (await t.get("/episodes")).json();
      expect(body.unread.map((e: { level: string }) => e.level)).toEqual(["N5"]);
    });
  });

  describe("the texts a card was met in", () => {
    const metIn = async (id: string) => (await t.get(`/met/${id}`)).json();

    it("lists the Learner's texts that use it, newest first, whichever batch they came from", async () => {
      const [first, second] = [await t.batchText(1, "N5", PASSAGE, "2026-02-01T10:00:00Z"), await t.batchText(2, "N4", PASSAGE, "2026-02-03T10:00:00Z")];
      const texts = [
        { id: second.id, episode: 2, title: "朝ごはん", at: "2026-02-03T10:00:00.000Z", level: "N4" },
        { id: first.id, episode: 1, title: "朝ごはん", at: "2026-02-01T10:00:00.000Z", level: "N5" },
      ];
      expect(await metIn(BATCH_POINT)).toEqual({ texts });
      expect(await metIn(EARLIER_POINT)).toEqual({ texts });
    });

    it("lists none for a card no text uses, a text still in draft, or another Learner's text", async () => {
      await t.batchText(1, "N5", DRAFT_PASSAGE);
      const other = await t.learners.add({ email: "b@example.com" });
      await t.texts.record({ kind: "batch", learnerId: other.id, passageId: PASSAGE, at: "2026-02-03T10:00:00Z", level: "N4", episode: 1, studyItemIds: [BATCH_POINT], episodeSummary: "", cast: ["x"] });
      expect(await metIn(BATCH_POINT)).toEqual({ texts: [] });
      await t.batchText(2, "N5", PASSAGE);
      const graph = buildGraph();
      graph.sentenceDemonstratesGrammar.length = 0;
      const unused = await setup(graph);
      await unused.batchText(1, "N5", PASSAGE);
      expect(await (await unused.get(`/met/${BATCH_POINT}`)).json()).toEqual({ texts: [] });
    });

    it("answers 400 for a malformed id or any query, 404 for a card that does not exist, 401 without a session", async () => {
      expect((await t.get("/met/nope")).status).toBe(400);
      expect((await t.get(`/met/${BATCH_POINT}?x=1`)).status).toBe(400);
      expect((await t.get(`/met/${ID(999)}`)).status).toBe(404);
      expect((await t.get(`/met/${BATCH_POINT}`, new Headers())).status).toBe(401);
    });
  });

  describe("a Batch Text", () => {
    it("serves its Sentences without translations, with Word links and the passage it Looks up in", async () => {
      const text = await t.batchText(3, "N5", PASSAGE);
      const view = await (await t.get(`/batch-texts/${text.id}`)).json();
      expect(view).toMatchObject({ passageId: PASSAGE, title: "朝ごはん", episode: { level: "N5", number: 3 } });
      expect(JSON.stringify(view)).not.toContain("I eat bread.");
      expect(view.sentences.every((s: object) => !("translation" in s))).toBe(true);
      const eat = view.sentences[0].runs.find((r: { text: string }) => r.text === "食べる");
      expect(eat).toMatchObject({ wordId: TABERU });
      expect(view.sentences[0].runs.find((r: { text: string }) => r.text === "パン")).toMatchObject({ wordId: null, grammar: null });
    });

    it("marks each run of a Grammar Point: this batch's, or one brought back from an earlier batch", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      const view = await (await t.get(`/batch-texts/${text.id}`)).json();
      const grammar = (s: number) => view.sentences[s].runs.map((r: { text: string; grammar: unknown }) => [r.text, r.grammar]);
      expect(grammar(0)).toEqual([
        ["パン", null],
        ["を", { id: BATCH_POINT, kind: "batch", occurrence: 0 }],
        ["食べる", { id: BATCH_POINT, kind: "batch", occurrence: 0 }],
        ["。", null],
      ]);
      expect(grammar(1)).toEqual([
        ["本", null],
        ["を", { id: EARLIER_POINT, kind: "earlier", occurrence: 0 }],
        ["見る", null],
        ["。", null],
      ]);
    });

    it("lists the cards in it once each, this batch's first, printed as grab cards", async () => {
      const graph = buildGraph();
      graph.sentenceDemonstratesGrammar.push(
        { id: ID(44), sentenceId: ID(3), grammarPointId: BATCH_POINT, spanStart: 2, spanEnd: 4, ...life },
        { id: ID(45), sentenceId: ID(2), grammarPointId: EARLIER_POINT, spanStart: 0, spanEnd: 1, ...life },
      );
      const other = await setup(graph);
      const text = await other.batchText(1, "N5", PASSAGE);
      const view = await (await other.get(`/batch-texts/${text.id}`)).json();
      expect(view.cards).toEqual([{ id: BATCH_POINT, pattern: "を食べる" }, { id: EARLIER_POINT, pattern: "を" }]);
    });

    it("carries its Confidence, or none for a text approved before ADR 0026", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      const viewOf = async () => (await t.get(`/batch-texts/${text.id}`)).json();
      expect(await viewOf()).toMatchObject({ batchTextId: text.id, confidence: null });
      await t.texts.setConfidence(t.learner.id, text.id, "medium");
      expect(await viewOf()).toMatchObject({ confidence: "medium" });
    });

    it("numbers each occurrence of a Grammar Point in reading order", async () => {
      const graph = buildGraph();
      graph.sentenceDemonstratesGrammar.push({ id: ID(44), sentenceId: ID(3), grammarPointId: BATCH_POINT, spanStart: 2, spanEnd: 4, ...life });
      const other = await setup(graph);
      const text = await other.batchText(1, "N5", PASSAGE);
      const view = await (await other.get(`/batch-texts/${text.id}`)).json();
      const occurrences = view.sentences.flatMap((s: { runs: { grammar: { id: string; occurrence: number } | null }[] }) => s.runs.flatMap((r) => (r.grammar?.id === BATCH_POINT ? [r.grammar.occurrence] : [])));
      expect(occurrences).toEqual([0, 0, 1]);
    });

    it("is not found for another id, a draft passage, or another Learner's text", async () => {
      expect((await t.get(`/batch-texts/${ID(999)}`)).status).toBe(404);
      const draft = await t.batchText(1, "N5", DRAFT_PASSAGE);
      expect((await t.get(`/batch-texts/${draft.id}`)).status).toBe(404);
    });

    it("follows the furigana setting by Word level, not by what the Learner knows: Mixed shows the text's own level, harder and Unlevelled", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      await t.progress.record({ learnerId: t.learner.id, studyItemId: studyItemId(BATCH_POINT), kind: "learn", passed: true, at: "2026-02-02T10:00:00Z" });
      const read = async () => furiganaOf(await (await t.get(`/batch-texts/${text.id}`)).json());

      expect(await read()).toEqual([["たべる"], ["ほん", "みる"]]);
      await t.learners.changePreferences(t.learner.id, { furigana: "on" });
      expect(await read()).toEqual([["たべる"], ["ほん", "みる"]]);
      await t.learners.changePreferences(t.learner.id, { furigana: "off" });
      expect(await read()).toEqual([[], []]);
    });

    it("leaves a Word easier than the text bare in Mixed", async () => {
      const text = await t.batchText(1, "N4", PASSAGE);
      expect(furiganaOf(await (await t.get(`/batch-texts/${text.id}`)).json())).toEqual([[], ["ほん", "みる"]]);
    });

    it("gives an Unlevelled batch furigana only for Words with no level", async () => {
      const text = await t.batchText(1, "unlevelled", PASSAGE);
      expect(furiganaOf(await (await t.get(`/batch-texts/${text.id}`)).json())).toEqual([[], ["ほん"]]);
    });
  });

  describe("Comprehension Marks", () => {
    const mark = { grammarPointId: BATCH_POINT, occurrence: 0, mark: "understood" as const };

    it("saves a mark and serves it back with the text, the latest per occurrence", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      expect((await t.post(`/batch-texts/${text.id}/marks`, mark)).status).toBe(200);
      expect((await t.post(`/batch-texts/${text.id}/marks`, { ...mark, mark: "not_understood" })).status).toBe(200);
      const view = await (await t.get(`/batch-texts/${text.id}`)).json();
      expect(view.marks).toEqual([{ ...mark, mark: "not_understood" }]);
    });

    it("never writes a Review", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      await t.post(`/batch-texts/${text.id}/marks`, mark);
      expect(await t.progress.log(t.learner.id)).toEqual([]);
    });

    it("is not found for an occurrence the text does not have, or a text that is not theirs", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      expect((await t.post(`/batch-texts/${text.id}/marks`, { ...mark, occurrence: 1 })).status).toBe(404);
      expect((await t.post(`/batch-texts/${text.id}/marks`, { ...mark, grammarPointId: ID(77) })).status).toBe(404);
      expect((await t.post(`/batch-texts/${ID(999)}/marks`, mark)).status).toBe(404);
      expect(await t.comprehensionMarks.forText(t.learner.id, text.id)).toEqual([]);
    });

    it("answers 400 for an unknown key, a bad mark, a negative occurrence or a malformed id, and 401 without a session", async () => {
      const text = await t.batchText(1, "N5", PASSAGE);
      for (const body of [{ ...mark, extra: 1 }, { ...mark, mark: "good" }, { ...mark, occurrence: -1 }, { ...mark, grammarPointId: "x" }, {}]) {
        expect((await t.post(`/batch-texts/${text.id}/marks`, body)).status).toBe(400);
      }
      expect((await t.post("/batch-texts/nope/marks", mark)).status).toBe(400);
      expect((await t.post(`/batch-texts/${text.id}/marks`, mark, new Headers())).status).toBe(401);
    });
  });

  describe("finishing a Batch Text", () => {
    it("marks it read and answers with the next Unread text, oldest first", async () => {
      const first = await t.batchText(1, "N5", PASSAGE, "2026-02-01T10:00:00Z");
      const third = await t.batchText(3, "N5", PASSAGE, "2026-02-05T10:00:00Z");
      const second = await t.batchText(2, "N5", PASSAGE, "2026-02-03T10:00:00Z");
      const res = await t.post(`/batch-texts/${first.id}/read`, {});
      expect(await res.json()).toEqual({ next: second.id });
      expect(await t.texts.readAt(t.learner.id, first.id)).toBe("2026-03-01T10:00:00.000Z");
      expect((await t.texts.unreadBatchTexts(t.learner.id)).map((x) => x.id).sort()).toEqual([third.id, second.id].sort());
    });

    it("answers with no next text when none is Unread, which sends the Learner to Today", async () => {
      const only = await t.batchText(1, "N5", PASSAGE);
      expect(await (await t.post(`/batch-texts/${only.id}/read`, {})).json()).toEqual({ next: null });
    });

    it("skips an Unread text whose passage is not approved yet", async () => {
      const only = await t.batchText(1, "N5", PASSAGE);
      await t.batchText(2, "N5", DRAFT_PASSAGE);
      expect(await (await t.post(`/batch-texts/${only.id}/read`, {})).json()).toEqual({ next: null });
    });

    it("keeps the first time when the text is read again", async () => {
      const only = await t.batchText(1, "N5", PASSAGE);
      await t.texts.markRead(t.learner.id, only.id, new Date("2026-02-20T10:00:00Z"));
      await t.post(`/batch-texts/${only.id}/read`, {});
      expect(await t.texts.readAt(t.learner.id, only.id)).toBe("2026-02-20T10:00:00.000Z");
    });

    it("refuses a text that is not the Learner's, or has no approved passage, and marks nothing", async () => {
      expect((await t.post(`/batch-texts/${ID(999)}/read`, {})).status).toBe(404);
      const draft = await t.batchText(1, "N5", DRAFT_PASSAGE);
      expect((await t.post(`/batch-texts/${draft.id}/read`, {})).status).toBe(404);
      expect(await t.texts.readAt(t.learner.id, draft.id)).toBeNull();
    });

    it("feeds nothing to the scheduler: reading is not a Review", async () => {
      const only = await t.batchText(1, "N5", PASSAGE);
      await t.post(`/batch-texts/${only.id}/read`, {});
      expect(await t.progress.log(t.learner.id)).toEqual([]);
    });
  });

  describe("a Reading Passage", () => {
    it("serves the passage with no episode, and its Grammar Points all as earlier ones", async () => {
      const view = await (await t.get(`/passages/${PASSAGE}`)).json();
      expect(view.episode).toBeNull();
      const kinds = view.sentences.flatMap((s: { runs: { grammar: { kind: string } | null }[] }) => s.runs).flatMap((r: { grammar: { kind: string } | null }) => (r.grammar ? [r.grammar.kind] : []));
      expect(new Set(kinds)).toEqual(new Set(["earlier"]));
      expect((await t.get(`/passages/${DRAFT_PASSAGE}`)).status).toBe(404);
    });
  });

  describe("lookups", () => {
    it("answers a Word with its reading, meaning and level, and logs a Lookup, not a Review", async () => {
      const res = await t.post("/lookups", { kind: "word", targetId: TABERU, passageId: PASSAGE });
      expect(await res.json()).toEqual({ kind: "word", label: "食べる", reading: "たべる", meanings: ["to eat", "to devour"], level: "N5" });
      expect(await t.lookups.list(t.learner.id)).toEqual([
        expect.objectContaining({ learnerId: t.learner.id, kind: "word", targetId: TABERU, passageId: PASSAGE, at: "2026-03-01T10:00:00.000Z" }),
      ]);
      expect(await t.progress.log(t.learner.id)).toEqual([]);
      expect(await t.progress.introduced(t.learner.id)).toEqual([]);
    });

    it("answers a Grammar Point with its pattern, meaning and formation, offering Learn now until the Learner has met it", async () => {
      const ask = async () => (await t.post("/lookups", { kind: "grammar_point", targetId: BATCH_POINT, passageId: PASSAGE })).json();
      expect(await ask()).toEqual({ kind: "grammar_point", id: BATCH_POINT, pattern: "〜を食べる", meaning: "eating something", formation: ["noun + を + verb"], met: false });
      await t.progress.record({ learnerId: t.learner.id, studyItemId: studyItemId(BATCH_POINT), kind: "learn", passed: true, at: "2026-02-02T10:00:00Z" });
      expect(await ask()).toMatchObject({ met: true });
      expect((await t.lookups.list(t.learner.id)).map((l) => [l.kind, l.targetId])).toEqual([["grammar_point", BATCH_POINT], ["grammar_point", BATCH_POINT]]);
    });

    it("logs a Lookup for each tap, and keeps them apart per Learner", async () => {
      await t.post("/lookups", { kind: "word", targetId: TABERU, passageId: PASSAGE });
      await t.post("/lookups", { kind: "word", targetId: TABERU, passageId: PASSAGE });
      expect(await t.lookups.list(t.learner.id)).toHaveLength(2);
      const other = await t.learners.add({ email: "b@example.com" });
      expect(await t.lookups.list(other.id)).toEqual([]);
    });

    it("refuses what is not a lookup, a target of the other kind, or an unknown passage, and logs nothing", async () => {
      expect((await t.post("/lookups", { nope: 1 })).status).toBe(400);
      expect((await t.post("/lookups", { kind: "word", targetId: ID(999), passageId: PASSAGE })).status).toBe(404);
      expect((await t.post("/lookups", { kind: "word", targetId: BATCH_POINT, passageId: PASSAGE })).status).toBe(404);
      expect((await t.post("/lookups", { kind: "grammar_point", targetId: TABERU, passageId: PASSAGE })).status).toBe(404);
      expect((await t.post("/lookups", { kind: "word", targetId: TABERU, passageId: ID(998) })).status).toBe(404);
      expect(await t.lookups.list(t.learner.id)).toEqual([]);
      expect(await t.progress.log(t.learner.id)).toEqual([]);
    });
  });
});
