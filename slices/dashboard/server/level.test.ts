import { describe, expect, it } from "vitest";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { LevelPage } from "../contract.ts";
import { buildLevel } from "./level.ts";
import { parsedAs } from "./parsed-as.ts";

const { graph, ids } = n5Fixture();
const kanji = Object.values(ids.kanji);
const grammar = Object.values(ids.grammar);
const contentGraph = createFakeContentGraph(graph);
const me = parsedAs(LearnerId, "00000000-0000-7000-8000-0000000000aa");
const NOW = new Date("2026-03-10T18:00:00Z");
const LONG_AGO = "2026-02-01T09:00:00Z";

const setup = () => {
  const progress = createFakeProgress();
  const texts = createFakeTexts();
  const pass = (studyItemId: string, at: string) => progress.record({ learnerId: me, studyItemId: parsedAs(StudyItemId, studyItemId), kind: "srs", passed: true, at });
  const batchText = (episode: number, level: "N5" | "N4") =>
    texts.record({
      kind: "batch", learnerId: me, passageId: "00000000-0000-7000-8000-0000000000a1", at: LONG_AGO, level, episode,
      studyItemIds: [parsedAs(StudyItemId, grammar[0]!)], episodeSummary: "", cast: ["たろう"],
    });
  const page = async (level: "N5" | "N4" = "N5") => parsedAs(LevelPage, await buildLevel({ progress, texts, contentGraph, learnerId: me, now: NOW, level }));
  return { texts, pass, batchText, page };
};

describe("buildLevel", () => {
  it("has one Grammar track, with nothing Known, due or read at the start", async () => {
    const { page } = setup();
    expect(await page()).toEqual({ level: "N5", grammarPoint: { total: grammar.length, known: 0 }, due: 0, textsRead: 0 });
  });

  it("counts the Grammar Points the Learner knows, and which are due now", async () => {
    const { pass, page } = setup();
    await pass(grammar[0]!, LONG_AGO);
    await pass(grammar[1]!, NOW.toISOString());
    const p = await page();
    expect(p.grammarPoint.known).toBe(2);
    expect(p.due).toBe(1);
  });

  it("counts Batch Texts read at this level and no other, never Unread ones", async () => {
    const { texts, batchText, page } = setup();
    const read = await batchText(1, "N5");
    await batchText(2, "N5");
    const elsewhere = await batchText(3, "N4");
    await texts.markRead(me, read.id, NOW);
    await texts.markRead(me, elsewhere.id, NOW);
    expect((await page()).textsRead).toBe(1);
    expect((await page("N4")).textsRead).toBe(1);
  });

  it("leaves another level's Known and due Grammar Points out, and ignores a Kanji left in the log", async () => {
    const { pass, page } = setup();
    await pass(grammar[0]!, LONG_AGO);
    await pass(kanji[0]!, LONG_AGO);
    expect(await page("N4")).toEqual({ level: "N4", grammarPoint: { total: 0, known: 0 }, due: 0, textsRead: 0 });
    expect((await page()).due).toBe(1);
  });
});
