import { describe, expect, it } from "vitest";
import type { ContentGraph } from "@ibbun/content-graph";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { Today } from "../contract.ts";
import { buildToday, type StudyPace } from "./today.ts";
import { parsedAs } from "./parsed-as.ts";

const { graph, ids } = n5Fixture();
const words = Object.values(ids.words);
const grammar = Object.values(ids.grammar);
const fake = createFakeContentGraph(graph);
const TITLES: Record<string, string> = { "00000000-0000-7000-8000-0000000000a1": "Morning tea", "00000000-0000-7000-8000-0000000000a2": "The station", "00000000-0000-7000-8000-0000000000a4": "Empty" };
const contentGraph = { ...fake, readingPassage: async (id: string) => (TITLES[id] ? { title: TITLES[id], sentences: TITLES[id] === "Empty" ? [] : [{ text: `${TITLES[id]}, first.` }, { text: "Second." }] } : null) } as unknown as ContentGraph;
const me = parsedAs(LearnerId, "00000000-0000-7000-8000-0000000000aa");
const NOW = new Date("2026-03-10T18:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000 - 9 * 3_600_000).toISOString();
const earlierToday = () => new Date(NOW.getTime() - 9 * 3_600_000).toISOString();

const setup = () => {
  const progress = createFakeProgress();
  const texts = createFakeTexts();
  const pass = (studyItemId: string, at: string, kind: "srs" | "manual" | "learn" = "srs") =>
    progress.record({ learnerId: me, studyItemId: parsedAs(StudyItemId, studyItemId), kind, passed: true, at });
  const batchText = (episode: number, passageId: string) =>
    texts.record({ kind: "batch", learnerId: me, passageId, at: daysAgo(10 - episode), level: "N5", episode, studyItemIds: [parsedAs(StudyItemId, grammar[0]!)], episodeSummary: "", cast: ["たろう"] });
  const today = async (learnerId = me, limits: Partial<StudyPace> = {}) => parsedAs(Today, await buildToday({ progress, texts, contentGraph, pace: async () => ({ batchSize: 7, newPerDay: null, reviewsPerDay: null, ...limits }), learnerId, now: NOW }));
  return { progress, texts, pass, batchText, today };
};

describe("buildToday", () => {
  it("shows zero due, nothing scheduled and no streak to a Learner with no Reviews", async () => {
    const { today } = setup();
    const t = await today();
    expect(t.due).toBe(0);
    expect(t.nextDue).toBeNull();
    expect(t.unread).toEqual({ next: null, more: 0 });
    expect(t.streakDays).toBe(0);
    expect(t.levels.map((l) => l.level)).toEqual(["N5", "N4", "N3", "N2", "N1"]);
    expect(t.levels[0]).toEqual({ level: "N5", total: grammar.length, known: 0 });
    expect(t.levels[1]).toEqual({ level: "N4", total: 0, known: 0 });
  });

  it("says how many new Grammar Points one Learn batch holds", async () => {
    const { today } = setup();
    expect((await today()).batchSize).toBe(7);
  });

  it("counts only the Grammar Point Reviews that are due", async () => {
    const { pass, today } = setup();
    for (const id of [grammar[0]!, grammar[1]!]) await pass(id, daysAgo(30));
    expect((await today()).due).toBe(2);
  });

  it("shows no more than what the Learner's daily limits leave", async () => {
    const { pass, today } = setup();
    for (const id of [grammar[0]!, grammar[1]!, grammar[2]!]) await pass(id, daysAgo(30));
    await pass(grammar[3]!, earlierToday());
    await pass(grammar[4]!, earlierToday(), "learn");
    expect(await today(me, { newPerDay: 4, reviewsPerDay: 3 })).toMatchObject({ batchSize: 3, due: 2, nextDue: null });
    expect(await today(me, { newPerDay: 1, reviewsPerDay: 1 })).toMatchObject({ batchSize: 0, due: 0, nextDue: null });
  });

  it("does not count Words that are still in the log", async () => {
    const { pass, today } = setup();
    await pass(words[0]!, daysAgo(30));
    await pass(grammar[0]!, daysAgo(30));
    expect((await today()).due).toBe(1);
  });

  it("leaves out Grammar Points that are not due yet, and says when the soonest comes due", async () => {
    const { pass, today } = setup();
    await pass(grammar[0]!, NOW.toISOString());
    const t = await today();
    expect(t.due).toBe(0);
    expect(new Date(t.nextDue!).getTime()).toBeGreaterThan(NOW.getTime());
  });

  it("gives no next time while Reviews are due", async () => {
    const { pass, today } = setup();
    await pass(grammar[0]!, daysAgo(30));
    await pass(grammar[1]!, NOW.toISOString());
    expect((await today()).nextDue).toBeNull();
  });

  it("names the oldest Unread Batch Text and counts the rest, without adding them to the number", async () => {
    const { batchText, today } = setup();
    await batchText(1, "00000000-0000-7000-8000-0000000000a1");
    await batchText(2, "00000000-0000-7000-8000-0000000000a2");
    await batchText(3, "00000000-0000-7000-8000-0000000000a3");
    const t = await today();
    expect(t.unread.next).toMatchObject({ episode: 1, title: "Morning tea", opening: "Morning tea, first." });
    expect(t.unread.more).toBe(2);
    expect(t.due).toBe(0);
  });

  it("still offers an Unread Batch Text whose passage is not in the Library, without a title", async () => {
    const { batchText, today } = setup();
    await batchText(1, "00000000-0000-7000-8000-0000000000ff");
    expect((await today()).unread.next).toMatchObject({ episode: 1, title: "", opening: "" });
  });

  it("offers a text without Sentences by its title alone", async () => {
    const { batchText, today } = setup();
    await batchText(1, "00000000-0000-7000-8000-0000000000a4");
    expect((await today()).unread.next).toMatchObject({ title: "Empty", opening: "" });
  });

  it("stops listing a Batch Text once it is read", async () => {
    const { texts, batchText, today } = setup();
    const first = await batchText(1, "00000000-0000-7000-8000-0000000000a1");
    await batchText(2, "00000000-0000-7000-8000-0000000000a2");
    await texts.markRead(me, first.id, NOW);
    const t = await today();
    expect(t.unread.next).toMatchObject({ episode: 2, title: "The station" });
    expect(t.unread.more).toBe(0);
  });

  it("counts Known Grammar Points per level: Placement makes one Known, a Learn pass alone does not", async () => {
    const { pass, today } = setup();
    await pass(grammar[0]!, daysAgo(2), "manual");
    await pass(grammar[1]!, daysAgo(2), "learn");
    expect((await today()).levels[0]).toEqual({ level: "N5", total: grammar.length, known: 1 });
  });

  it("counts a streak of days in a row ending today", async () => {
    const { pass, today } = setup();
    await pass(grammar[0]!, earlierToday());
    for (const n of [1, 2, 4]) await pass(grammar[0]!, daysAgo(n));
    expect((await today()).streakDays).toBe(3);
  });

  it("keeps the streak alive until the day is over", async () => {
    const { pass, today } = setup();
    for (const n of [1, 2]) await pass(grammar[0]!, daysAgo(n));
    expect((await today()).streakDays).toBe(2);
  });

  it("ends the streak after a missed day", async () => {
    const { pass, today } = setup();
    await pass(grammar[0]!, daysAgo(2));
    expect((await today()).streakDays).toBe(0);
  });

  it("does not show another Learner's progress or texts", async () => {
    const { pass, batchText, today } = setup();
    await pass(grammar[0]!, daysAgo(30));
    await batchText(1, "00000000-0000-7000-8000-0000000000a1");
    const t = await today(parsedAs(LearnerId, "00000000-0000-7000-8000-0000000000bb"));
    expect(t.due).toBe(0);
    expect(t.unread).toEqual({ next: null, more: 0 });
    expect(t.streakDays).toBe(0);
  });
});
