import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseStrict } from "../parse.ts";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import type { NewBatchText, NewPracticeText, Texts } from "../texts.ts";

const learner = () => parseStrict(LearnerId, randomUUID(), "id");
const HOUR = 3_600_000;
const T0 = Date.parse("2026-11-01T00:00:00.000Z");
const hour = (n: number) => new Date(T0 + n * HOUR).toISOString();

const batch = (learnerId: LearnerId, at: string, episode = 1): NewBatchText => ({
  kind: "batch",
  learnerId,
  level: "N4",
  episode,
  studyItemIds: [parseStrict(StudyItemId, randomUUID(), "id"), parseStrict(StudyItemId, randomUUID(), "id")],
  passageId: randomUUID(),
  episodeSummary: "ゆきが駅で友だちに会った。",
  cast: ["ゆき", "たろう"],
  at,
});

const story: NonNullable<NewBatchText["story"]> = {
  worldId: "talking-animal",
  worldDescription: "everyday life, except that animals talk",
  placeId: "roof-at-night",
  shapeId: "secret-revealed",
  mood: "funny",
  object: "a letter",
  ending: "a surprise",
  themeWords: [{ text: "しっぽ", reading: "しっぽ", meaning: "tail" }],
  names: [{ text: "田中", reading: "たなか" }],
};

const practice = (learnerId: LearnerId, at: string): NewPracticeText => ({
  kind: "practice",
  learnerId,
  level: "N5",
  passageType: "any",
  length: "short",
  topic: "旅行",
  passageId: randomUUID(),
  at,
});

export const textsContract = (make: () => Promise<Texts>) => {
  describe("Batch Text and Practice Text records", () => {
    it("records Batch Texts and reads them back oldest first, for that Learner only", async () => {
      const texts = await make();
      const l = learner();
      const second = await texts.record(batch(l, hour(5), 2));
      const first = await texts.record({ ...batch(l, "2026-11-01T09:00:00+09:00"), level: "unlevelled" });
      await texts.record(batch(learner(), hour(1)));
      expect(first.at).toBe(hour(0));
      expect(first.id).not.toBe(second.id);
      expect(await texts.batchTexts(l)).toEqual([first, second]);
      expect(await texts.practiceTexts(l)).toEqual([]);
    });

    it("numbers a Learner's Batch Texts in order, also when two were recorded with the same number", async () => {
      const texts = await make();
      const l = learner();
      await texts.record(batch(l, hour(0), 1));
      await texts.record(batch(l, hour(1), 2));
      await texts.record(batch(l, hour(2), 2));
      await texts.record(batch(learner(), hour(1), 2));
      expect((await texts.batchTexts(l)).map((t) => t.episode)).toEqual([1, 2, 3]);
      expect((await texts.unreadBatchTexts(l)).map((t) => t.episode)).toEqual([1, 2, 3]);
    });

    it("records Practice Texts apart from Batch Texts", async () => {
      const texts = await make();
      const l = learner();
      const p = await texts.record(practice(l, hour(0)));
      const { topic: _, ...noTopic } = practice(l, hour(1));
      const q = await texts.record({ ...noTopic, length: "exam" });
      expect(await texts.practiceTexts(l)).toEqual([p, q]);
      expect(await texts.batchTexts(l)).toEqual([]);
    });

    it("refuses a record that does not parse", async () => {
      const texts = await make();
      const l = learner();
      await expect(texts.record({ ...batch(l, hour(0)), episode: 0 })).rejects.toThrow();
      await expect(texts.record({ ...practice(l, hour(0)), level: "unlevelled" } as never)).rejects.toThrow();
      expect(await texts.batchTexts(l)).toEqual([]);
    });
  });

  describe("the story of a Batch Text", () => {
    it("is read back as recorded, with or without the optional extras", async () => {
      const texts = await make();
      const l = learner();
      const { mood: _, object: __, ending: ___, ...noExtras } = story;
      await texts.record({ ...batch(l, hour(0)), story });
      await texts.record({ ...batch(l, hour(1)), story: { ...noExtras, themeWords: [], names: [] } });
      await texts.record(batch(l, hour(2)));
      const stored = await texts.batchTexts(l);
      expect(stored.map((t) => t.story)).toEqual([story, { ...noExtras, themeWords: [], names: [] }, undefined]);
    });

    it.each([
      ["an unknown key", { ...story, weather: "rain" }],
      ["a blank description", { ...story, worldDescription: " " }],
      ["an id that is not a slug", { ...story, placeId: "Roof At Night" }],
      ["6 theme words", { ...story, themeWords: Array(6).fill(story.themeWords[0]) }],
      ["4 names", { ...story, names: Array(4).fill(story.names[0]) }],
      ["a mood that is too long", { ...story, mood: "a".repeat(101) }],
      ["a theme word without a reading", { ...story, themeWords: [{ text: "鍵", meaning: "key" }] }],
    ])("is refused with %s", async (_, bad) => {
      const texts = await make();
      const l = learner();
      await expect(texts.record({ ...batch(l, hour(0)), story: bad } as NewBatchText)).rejects.toThrow("story");
      expect(await texts.batchTexts(l)).toEqual([]);
    });
  });

  describe("Unread Batch Texts", () => {
    it("lists a Batch Text as Unread until it is marked read, oldest first, for that Learner only", async () => {
      const texts = await make();
      const l = learner();
      const second = await texts.record(batch(l, hour(5), 2));
      const first = await texts.record(batch(l, hour(0)));
      await texts.record(batch(learner(), hour(1)));
      expect(await texts.unreadBatchTexts(l)).toEqual([first, second]);
      await texts.markRead(l, first.id, new Date(hour(6)));
      expect(await texts.unreadBatchTexts(l)).toEqual([second]);
      await texts.markRead(l, second.id, new Date(hour(7)));
      expect(await texts.unreadBatchTexts(l)).toEqual([]);
    });

    it("marks a text read once: reading it again changes nothing", async () => {
      const texts = await make();
      const l = learner();
      const text = await texts.record(batch(l, hour(0)));
      await texts.markRead(l, text.id, new Date(hour(1)));
      await texts.markRead(l, text.id, new Date(hour(2)));
      expect(await texts.readAt(l, text.id)).toBe(hour(1));
      expect(await texts.readAt(l, (await texts.record(batch(l, hour(3)))).id)).toBeNull();
    });

    it("refuses to mark a text read that is not the Learner's Batch Text", async () => {
      const texts = await make();
      const [l, other] = [learner(), learner()];
      const mine = await texts.record(batch(l, hour(0)));
      const practiced = await texts.record(practice(l, hour(0)));
      await expect(texts.markRead(other, mine.id, new Date(hour(1)))).rejects.toThrow();
      await expect(texts.markRead(l, practiced.id, new Date(hour(1)))).rejects.toThrow();
      await expect(texts.markRead(l, randomUUID(), new Date(hour(1)))).rejects.toThrow();
      expect(await texts.unreadBatchTexts(l)).toEqual([mine]);
    });
  });

  describe("Confidence", () => {
    it("records a Batch Text with no Confidence and sets it once", async () => {
      const texts = await make();
      const l = learner();
      const earlier = await texts.record(batch(l, hour(0)));
      const text = await texts.record(batch(l, hour(1), 2));
      expect(text).toMatchObject({ confidence: null });
      await texts.setConfidence(l, text.id, "medium");
      expect(await texts.batchTexts(l)).toEqual([earlier, { ...text, confidence: "medium" }]);
    });

    it("refuses to set a Confidence twice", async () => {
      const texts = await make();
      const l = learner();
      const text = await texts.record(batch(l, hour(0)));
      await texts.setConfidence(l, text.id, "low");
      await expect(texts.setConfidence(l, text.id, "high")).rejects.toThrow(/already/);
      expect(await texts.batchTexts(l)).toEqual([{ ...text, confidence: "low" }]);
    });

    it("lists the Batch Text Confidences of every Learner from a time on, without Practice Texts", async () => {
      const texts = await make();
      const a = learner();
      const b = learner();
      const before = await texts.record(batch(a, hour(0)));
      const pending = await texts.record(batch(b, hour(6)));
      const rated = await texts.record(batch(a, hour(5)));
      await texts.record(practice(b, hour(7)));
      await texts.setConfidence(a, before.id, "high");
      await texts.setConfidence(a, rated.id, "low");
      const mine = new Set([before, rated, pending].map((t) => t.passageId));
      const since = (await texts.batchConfidencesSince(new Date(hour(5)))).filter((t) => mine.has(t.passageId));
      expect(since).toEqual([
        { passageId: rated.passageId, confidence: "low", at: hour(5) },
        { passageId: pending.passageId, confidence: null, at: hour(6) },
      ]);
    });

    it("refuses an invalid time when listing Confidences", async () => {
      const texts = await make();
      await expect(texts.batchConfidencesSince(new Date("nope"))).rejects.toThrow();
    });

    it("refuses a Confidence on a text that is not the Learner's Batch Text, or one that is not offered", async () => {
      const texts = await make();
      const [l, other] = [learner(), learner()];
      const mine = await texts.record(batch(l, hour(0)));
      const practiced = await texts.record(practice(l, hour(0)));
      await expect(texts.setConfidence(other, mine.id, "high")).rejects.toThrow();
      await expect(texts.setConfidence(l, practiced.id, "high")).rejects.toThrow();
      await expect(texts.setConfidence(l, "nope", "high")).rejects.toThrow();
      await expect(texts.setConfidence(l, mine.id, "green" as never)).rejects.toThrow();
      expect(await texts.batchTexts(l)).toEqual([mine]);
      expect(await texts.practiceTexts(l)).toEqual([practiced]);
    });
  });

  describe("the rolling 24 h count", () => {
    it("counts each kind separately in the 24 h up to the given time", async () => {
      const texts = await make();
      const l = learner();
      await texts.record(batch(l, hour(0)));
      await texts.record(batch(l, hour(10)));
      await texts.record(batch(l, hour(23)));
      await texts.record(practice(l, hour(20)));
      await texts.record(batch(learner(), hour(20)));
      const at = new Date(T0 + 24 * HOUR);
      expect(await texts.countLast24h(l, "batch", at)).toBe(2);
      expect(await texts.countLast24h(l, "practice", at)).toBe(1);
      expect(await texts.countLast24h(l, "batch", new Date(T0 + 24 * HOUR - 1))).toBe(3);
      expect(await texts.countLast24h(l, "batch", new Date(T0 + 10 * HOUR))).toBe(2);
      expect(await texts.countLast24h(learner(), "practice", at)).toBe(0);
    });
  });

  describe("rejected Texts", () => {
    const rejects = async (text: Record<string, unknown>) => {
      const texts = await make();
      await expect(texts.record(text as never)).rejects.toThrow();
    };
    const l = () => learner();

    it("rejects an unknown key on a Batch Text", () => rejects({ ...batch(l(), hour(0)), extra: 1 }));
    it("rejects an unknown key on a Practice Text", () => rejects({ ...practice(l(), hour(0)), extra: 1 }));
    it("rejects an episode summary over the bound", () => rejects({ ...batch(l(), hour(0)), episodeSummary: "あ".repeat(4001) }));
    it("rejects a blank cast name", () => rejects({ ...batch(l(), hour(0)), cast: [" "] }));
    it("rejects a cast over the bound", () => rejects({ ...batch(l(), hour(0)), cast: Array.from({ length: 51 }, () => "ゆき") }));
    it("rejects a batch with no Study Items", () => rejects({ ...batch(l(), hour(0)), studyItemIds: [] }));
    it("rejects a batch with more Study Items than the bound", () =>
      rejects({ ...batch(l(), hour(0)), studyItemIds: Array.from({ length: 501 }, () => randomUUID()) }));
    it("rejects an episode over the bound", () => rejects({ ...batch(l(), hour(0)), episode: 100_001 }));
    it("rejects a blank passage type", () => rejects({ ...batch(l(), hour(0)), passageType: "" }));
    it("rejects a blank Practice Text topic", () => rejects({ ...practice(l(), hour(0)), topic: "   " }));
    it("rejects a Practice Text length that is not offered", () => rejects({ ...practice(l(), hour(0)), length: "long" }));
    it("rejects a timestamp with no offset", () => rejects({ ...practice(l(), hour(0)), at: "2026-11-01T00:00:00" }));
  });

  describe("rejected reads and writes", () => {
    it("rejects a text id that is not a UUID", async () => {
      const texts = await make();
      const l = learner();
      await expect(texts.markRead(l, "nope", new Date(hour(1)))).rejects.toThrow();
      await expect(texts.readAt(l, "nope")).rejects.toThrow();
    });

    it("rejects an invalid date", async () => {
      const texts = await make();
      const l = learner();
      const mine = await texts.record(batch(l, hour(0)));
      await expect(texts.markRead(l, mine.id, new Date(Number.NaN))).rejects.toThrow();
      await expect(texts.countLast24h(l, "batch", new Date(Number.NaN))).rejects.toThrow();
      expect(await texts.unreadBatchTexts(l)).toEqual([mine]);
    });
  });
};
