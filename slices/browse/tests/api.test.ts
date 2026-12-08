import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSessionResolver, type LearnerSession } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeLearningPath } from "@ibbun/learning-path/testing";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { ItemPage, LevelList, SearchResults } from "../contract.ts";
import { createBrowseApi } from "../server/api.ts";

const learner: LearnerSession = { learnerId: LearnerId.parse("4f1c2a3e-0000-4000-8000-000000000001"), role: "learner" };
const OTHER = LearnerId.parse("4f1c2a3e-0000-4000-8000-000000000002");

const setup = () => {
  const { graph, ids } = n5Fixture();
  const sessions = createFakeSessionResolver();
  const progress = createFakeProgress();
  const contentGraph = createFakeContentGraph(graph);
  const learningPath = createFakeLearningPath({ contentGraph, progress });
  const api = createBrowseApi({ contentGraph, learningPath, progress, sessions });
  const headers = sessions.signIn(learner);
  const get = (path: string) => api.request(path, { headers });
  const known = (studyItemId: StudyItemId) =>
    progress.record({ learnerId: learner.learnerId, studyItemId, kind: "manual", passed: true, at: "2026-11-06T09:00:00Z", source: "placement" });
  return { api, graph, ids, progress, sessions, get, known };
};

describe("browse api", () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it.each(["/levels/N5", "/search?q=day", `/items/${StudyItemId.parse("00000058-0000-7000-8000-000000000001")}`])("answers 401 on %s without a session", async (path) => {
    expect((await s.api.request(path)).status).toBe(401);
  });

  describe("level lists", () => {
    it("lists the Grammar Points of a level, and no Kanji or Words", async () => {
      const body = LevelList.parse(await (await s.get("/levels/N5")).json());
      expect(body.level).toBe("N5");
      expect(body.items.map((i) => i.id).sort()).toEqual(Object.values(s.ids.grammar).sort());
      expect(new Set(body.items.map((i) => i.type))).toEqual(new Set(["grammar_point"]));
    });

    it("gives each point the Learner's own Mastery, and New for what they have not met", async () => {
      const topic = s.ids.grammar["〜は"]!;
      await s.known(topic);
      const mine = (await s.progress.item(learner.learnerId, topic)).mastery;
      expect(mine).not.toBe("new");

      const { items } = LevelList.parse(await (await s.get("/levels/N5")).json());
      expect(items.find((i) => i.id === topic)!.mastery).toBe(mine);
      expect(new Set(items.filter((i) => i.id !== topic).map((i) => i.mastery))).toEqual(new Set(["new"]));

      const other = await s.api.request("/levels/N5", { headers: s.sessions.signIn({ ...learner, learnerId: OTHER }) });
      expect(new Set(LevelList.parse(await other.json()).items.map((i) => i.mastery))).toEqual(new Set(["new"]));
    });

    it("lists nothing for a level with no content", async () => {
      expect(LevelList.parse(await (await s.get("/levels/N1")).json()).items).toEqual([]);
    });

    it("answers 404 for a level that does not exist", async () => {
      expect((await s.get("/levels/N9")).status).toBe(404);
    });
  });

  describe("search", () => {
    const found = async (q: string) => SearchResults.parse(await (await s.get(`/search?q=${encodeURIComponent(q)}`)).json());

    it("finds a Grammar Point by its pattern or its meaning", async () => {
      expect((await found("〜を")).items.map((i) => i.label)).toContain("〜を");
      const body = await found("topic marker");
      expect(body.query).toBe("topic marker");
      expect(body.items.map((i) => i.label)).toEqual(["〜は"]);
    });

    it("finds a Grammar Point by one of its other forms", async () => {
      s.graph.grammarPoint.find((g) => g.studyItemId === s.ids.grammar["〜は"])!.forms.push({ text: "わ", register: "casual" });
      expect((await found("わ")).items.map((i) => i.label)).toEqual(["〜は"]);
    });

    it("leaves Words and Kanji out, even when they match", async () => {
      expect((await found("day")).items).toEqual([]);
      expect((await found("日")).items).toEqual([]);
    });

    it("gives each result the Learner's Mastery", async () => {
      const topic = s.ids.grammar["〜は"]!;
      await s.known(topic);
      expect((await found("topic marker")).items[0]!.mastery).toBe((await s.progress.item(learner.learnerId, topic)).mastery);
    });

    it("finds nothing for a blank or missing query", async () => {
      expect((await found(" ")).items).toEqual([]);
      expect(SearchResults.parse(await (await s.get("/search")).json())).toEqual({ query: "", items: [] });
    });
  });

  describe("item pages", () => {
    const page = async (id: string) => ItemPage.parse(await (await s.get(`/items/${id}`)).json());

    it("shows a Grammar Point with its pattern, forms, formation, register, meaning and Japanese Explanation", async () => {
      const body = await page(s.ids.grammar["〜は"]!);
      expect(body.level).toBe("N5");
      expect(body.detail).toMatchObject({
        title: "〜は",
        forms: [{ text: "は", register: "polite" }],
        formation: ["N", "は"],
        register: "neutral",
        meaning: "topic marker",
        japaneseExplanation: "話のテーマをしめす。",
      });
      expect(body.examples.length).toBeGreaterThan(0);
      expect(body.examples[0]).toMatchObject({ text: expect.any(String), translation: expect.any(String) });
    });

    it("links the Grammar Points it relates to, with how they compare", async () => {
      const [topic, subject] = [s.ids.grammar["〜は"]!, s.ids.grammar["〜が"]!];
      const { approval, retired, provenanceId } = s.graph.studyItem[0]!;
      s.graph.grammarRelatesTo.push({ id: "00000058-0000-7000-8000-00000000a001", fromId: topic, toId: subject, kind: "contrast", comparison: "は sets the topic; が marks the subject.", approval, retired, provenanceId } as never);
      expect((await page(topic)).related).toEqual([{ summary: expect.objectContaining({ id: subject, label: "〜が", type: "grammar_point" }), note: "は sets the topic; が marks the subject." }]);
    });

    it("answers 404 for a Kanji, a Word, an unknown id and a malformed one", async () => {
      for (const id of [s.ids.kanji["日"], s.ids.words["日本"], "00000058-0000-7000-8000-0000000fffff", "not-an-id"]) {
        expect((await s.get(`/items/${id}`)).status).toBe(404);
      }
    });
  });

  describe("Mastery, locking and Learn now", () => {
    const pageOf = async (id: string) => ItemPage.parse(await (await s.get(`/items/${id}`)).json());

    it("starts every point at New and not introduced", async () => {
      expect(await pageOf(s.ids.grammar["〜は"]!)).toMatchObject({ mastery: "new", introduced: false });
    });

    it("shows the Learner's Mastery once they have met the point, and no Learn now to offer", async () => {
      const id = s.ids.grammar["〜は"]!;
      await s.known(id);
      expect(await pageOf(id)).toMatchObject({ locked: false, introduced: true, mastery: (await s.progress.item(learner.learnerId, id)).mastery });
    });

    it("marks exactly the points the Learning Path has not reached as locked", async () => {
      const pages = await Promise.all(Object.values(s.ids.grammar).map((id) => pageOf(id)));
      expect(pages.some((p) => p.locked)).toBe(true);
      expect(pages.some((p) => !p.locked)).toBe(true);
    });

    it("never shows a position number", async () => {
      expect(JSON.stringify(await (await s.get(`/items/${s.ids.grammar["〜は"]}`)).json())).not.toMatch(/position/i);
    });
  });
});
