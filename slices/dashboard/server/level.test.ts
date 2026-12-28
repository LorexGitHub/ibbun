import { describe, expect, it } from "vitest";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeProgress, createFakeTexts } from "@ibbun/progress/testing";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { WayUp } from "../contract.ts";
import { buildWayUp } from "./level.ts";
import { parsedAs } from "./parsed-as.ts";

const { graph, ids } = n5Fixture();
const words = Object.values(ids.words);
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
  const step = async (level: "N5" | "N4" = "N5") => (await way()).find((one) => one.level === level);
  const way = async () => parsedAs(WayUp, await buildWayUp({ progress, texts, contentGraph, learnerId: me })).levels;
  return { texts, progress, pass, batchText, step, way };
};

describe("buildWayUp", () => {
  it("lists the five levels from N5 to N1, none started", async () => {
    const empty = { total: 0, known: 0, textsRead: 0, started: false };
    expect(await setup().way()).toEqual([
      { ...empty, level: "N5", total: grammar.length },
      { ...empty, level: "N4" },
      { ...empty, level: "N3" },
      { ...empty, level: "N2" },
      { ...empty, level: "N1" },
    ]);
  });

  it("counts the Grammar Points the Learner knows at each level", async () => {
    const { pass, step } = setup();
    await pass(grammar[0]!, LONG_AGO);
    await pass(grammar[1]!, LONG_AGO);
    expect(await step()).toMatchObject({ known: 2, started: true });
    expect(await step("N4")).toMatchObject({ known: 0, started: false });
  });

  it("calls a level started once a Grammar Point of it was introduced, Known or not", async () => {
    const { progress, step } = setup();
    await progress.record({ learnerId: me, studyItemId: parsedAs(StudyItemId, grammar[0]!), kind: "srs", passed: false, at: LONG_AGO });
    expect(await step()).toMatchObject({ known: 0, started: true });
  });

  it("counts Batch Texts read at each level, never Unread ones", async () => {
    const { texts, batchText, step } = setup();
    const read = await batchText(1, "N5");
    await batchText(2, "N5");
    expect(await step()).toMatchObject({ textsRead: 0, started: false });
    await texts.markRead(me, read.id, NOW);
    expect(await step()).toMatchObject({ textsRead: 1, started: true });
    expect(await step("N4")).toMatchObject({ textsRead: 0, started: false });
  });

  it("ignores a Word left in the log", async () => {
    const { pass, step } = setup();
    await pass(words[0]!, LONG_AGO);
    expect(await step()).toMatchObject({ known: 0, started: false });
  });
});
