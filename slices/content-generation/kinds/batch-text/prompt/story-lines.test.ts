import type { BatchText } from "@ibbun/progress";
import { describe, expect, it } from "vitest";
import { PARTS } from "./parts/index.ts";
import { keepLines, storyLines } from "./story-lines.ts";

type Story = NonNullable<BatchText["story"]>;
type Level = Parameters<typeof storyLines>[0]["level"];

const asked = (worldId: string, placeId: string, shapeId: string, level: Level, extras: Partial<Story> = {}) => {
  const world = PARTS.worlds.find((w) => w.id === worldId)!;
  const place = world.places.find((p) => p.id === placeId)!;
  const shape = PARTS.shapes.find((s) => s.id === shapeId)!;
  const story: Story = { worldId, worldDescription: world.description, placeId, shapeId, themeWords: world.themeWords, names: [], ...extras };
  return { story, place, shape, level, worldDrives: false };
};
const lines = (...args: Parameters<typeof asked>) => storyLines(asked(...args));
const text = (...args: Parameters<typeof asked>) => lines(...args).join("\n");

const names = [
  { text: "田中", reading: "たなか" },
  { text: "ミナ", reading: "みな" },
];

describe("storyLines", () => {
  it("names the World, Place, Plot Shape, extras and theme words", () => {
    const written = text("demon-king-job", "convenience-store", "choice", "N4", { mood: "calm", object: "a key", ending: "it ends happily" });
    for (const part of ["a retired demon king works", "Place: a convenience store.", "choose between two good things", "calm", "a key", "it ends happily"])
      expect(written).toContain(part);
    expect(written).toContain("You may use these words, spelled exactly like this, even if they are above the level: 魔王, 勇者.");
  });

  it("leaves no line for a missing extra or an empty list of theme words", () => {
    const bare = lines("everyday", "library", "choice", "N5");
    const full = lines("everyday", "library", "choice", "N5", { mood: "calm", object: "a key", ending: "it ends happily" });
    expect(full).toHaveLength(bare.length + 3);
    expect(bare.every((line) => line.trim().length > 0)).toBe(true);
    expect(bare.join("\n")).not.toMatch(/undefined|Mood|Ending|these words/);
  });

  it("asks for common names when none are given", () => {
    expect(text("everyday", "library", "choice", "N5")).toContain("such as ジョン, 田中, 山田 or 佐藤");
  });

  it("uses the given names", () => {
    const written = text("everyday", "library", "choice", "N5", { names });
    expect(written).toContain("Use these names, spelled exactly like this: 田中, ミナ.");
    expect(written).not.toContain("ジョン");
  });

  it("gives N5 two characters and one day, in time order", () => {
    expect(text("everyday", "library", "choice", "N5")).toContain("Two named characters. It all happens in one day, told in time order.");
  });

  it.each(["N4", "N3", "N2", "N1", "unlevelled"] as const)("gives %s one to three characters", (level) => {
    expect(text("everyday", "library", "choice", level)).toContain("One to three named characters.");
    expect(text("everyday", "library", "choice", level)).not.toContain("one day");
  });

  it.each([
    ["N5", true],
    ["N4", true],
    ["N3", false],
    ["N1", false],
  ] as const)("asks %s for time order: %s", (level, ordered) => {
    expect(text("everyday", "library", "choice", level).includes("time order")).toBe(ordered);
  });

  it.each([
    ["N5", "no alcohol"],
    ["N4", "no alcohol"],
    ["N3", "alcohol only in passing"],
    ["unlevelled", "alcohol only in passing"],
  ] as const)("limits alcohol at %s: %s", (level, rule) => {
    expect(text("everyday", "library", "choice", level)).toContain(`No violence, death, politics or anything sexual, and ${rule}.`);
  });

  it("asks for an original story that every Grammar Point serves", () => {
    const written = text("everyday", "library", "choice", "N5");
    expect(written).toContain("Make it your own: no existing characters, series or titles.");
    expect(written).toContain("Every Grammar Point must serve the story");
  });

  it.each([
    ["small-mystery", true],
    ["secret-revealed", true],
    ["choice", false],
  ])("asks %s for one clear explanation: %s", (shape, explained) => {
    expect(text("everyday", "library", shape, "N3").includes("one clear explanation")).toBe(explained);
  });

  it("makes the World cause the main event only when it drives the plot", () => {
    const quiet = asked("talking-animal", "roof-at-night", "choice", "N5");
    const driven = storyLines({ ...quiet, worldDrives: true });
    const extra = driven.filter((line) => !storyLines(quiet).includes(line));
    expect(extra).toEqual(["The main event must happen because of this World, and could not happen without it. You decide how."]);
  });

  it("writes the lines for a talking animal at N5", () => {
    expect(lines("talking-animal", "roof-at-night", "secret-revealed", "N5", { mood: "funny" })).toMatchInlineSnapshot(`
      [
        "World: everyday life, except that some animals talk.",
        "Place: a roof at night.",
        "Plot: Someone has been keeping a harmless secret, and it comes out.",
        "Give the reason in one clear explanation.",
        "Mood: funny.",
        "Two named characters. It all happens in one day, told in time order.",
        "Build the story on one idea of your own. Something must change because of it, and the ending must pay it off.",
        "Every Grammar Point must serve the story: no sentence or question that is there only to use one.",
        "You may use these words, spelled exactly like this, even if they are above the level: しっぽ.",
        "Give the characters common names, such as ジョン, 田中, 山田 or 佐藤.",
        "Make it your own: no existing characters, series or titles.",
        "No violence, death, politics or anything sexual, and no alcohol.",
      ]
    `);
  });

  it("writes the lines for a demon king's job at N4", () => {
    expect(lines("demon-king-job", "convenience-store", "misunderstanding", "N4", { mood: "funny" })).toMatchInlineSnapshot(`
      [
        "World: a modern town where a retired demon king works an ordinary job.",
        "Place: a convenience store.",
        "Plot: One person understands something wrongly, and later learns what was really meant.",
        "Mood: funny.",
        "One to three named characters. Tell it in time order.",
        "Build the story on one idea of your own. Something must change because of it, and the ending must pay it off.",
        "Every Grammar Point must serve the story: no sentence or question that is there only to use one.",
        "You may use these words, spelled exactly like this, even if they are above the level: 魔王, 勇者.",
        "Give the characters common names, such as ジョン, 田中, 山田 or 佐藤.",
        "Make it your own: no existing characters, series or titles.",
        "No violence, death, politics or anything sexual, and no alcohol.",
      ]
    `);
  });

  it("writes the lines for a palace intrigue at N2", () => {
    expect(lines("palace-intrigue", "medicine-room", "secret-revealed", "N2", { mood: "tense", object: "a letter" })).toMatchInlineSnapshot(`
      [
        "World: an imperial palace of long ago, full of rules and rivals.",
        "Place: a medicine room.",
        "Plot: Someone has been keeping a harmless secret, and it comes out.",
        "Give the reason in one clear explanation.",
        "Mood: tense.",
        "An important thing in it: a letter.",
        "One to three named characters. It may cover any span of time.",
        "Build the story on one idea of your own. Something must change because of it, and the ending must pay it off.",
        "Every Grammar Point must serve the story: no sentence or question that is there only to use one.",
        "You may use these words, spelled exactly like this, even if they are above the level: 後宮, 皇帝, 毒.",
        "Give the characters common names, such as ジョン, 田中, 山田 or 佐藤.",
        "Make it your own: no existing characters, series or titles.",
        "No violence, death, politics or anything sexual, and alcohol only in passing.",
      ]
    `);
  });
});

describe("keepLines", () => {
  it("repeats the World, theme words and names for a rewrite", () => {
    const { story } = asked("demon-king-job", "convenience-store", "choice", "N4", { names });
    expect(keepLines(story)).toEqual([
      "Keep the same World (a modern town where a retired demon king works an ordinary job) and the same Place.",
      "Keep these names, spelled exactly like this: 田中, ミナ.",
      "Keep these words where the text has them, spelled exactly like this: 魔王, 勇者.",
    ]);
  });

  it("leaves out names and words the story does not have", () => {
    const { story } = asked("everyday", "library", "choice", "N5");
    expect(keepLines(story)).toEqual(["Keep the same World (everyday life as it really is) and the same Place.", "Keep the same names."]);
  });
});
