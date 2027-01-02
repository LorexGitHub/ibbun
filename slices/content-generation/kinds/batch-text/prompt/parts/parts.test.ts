import { readdirSync } from "node:fs";
import { join } from "node:path";
import { NewBatchText } from "@ibbun/progress";
import { describe, expect, it } from "vitest";
import n5 from "../pools/n5.json" with { type: "json" };
import { POINTS, SITUATION_TAGS } from "../points.ts";
import { GENRES } from "../scenes.ts";
import { PARTS } from "./index.ts";
import { Extras, Name, PlotShape, World } from "./schema.ts";

const { worlds, shapes, extras, names } = PARTS;
const places = worlds.flatMap((w) => w.places);
const ids = (items: readonly { id: string }[]) => items.map((i) => i.id);
const repeated = (values: string[]) => values.filter((v, i) => values.indexOf(v) !== i);

describe("the story parts", () => {
  it("holds everyday and the fiction Worlds, one file each, named after its id", () => {
    const files = readdirSync(join(import.meta.dirname, "worlds"));
    expect(files.sort()).toEqual(ids(worlds).filter((id) => id !== "everyday").map((id) => `${id}.json`).sort());
  });

  it("has an everyday Place for every shipped Grammar Point, and no everyday theme words", () => {
    const everyday = worlds.find((w) => w.id === "everyday")!;
    const homeless = Object.values(POINTS).filter((point) => !everyday.places.some((place) => point.situationTags.every((tag) => place.tags.includes(tag))));
    expect(homeless.map((point) => point.form)).toEqual([]);
    expect(everyday.themeWords).toEqual([]);
  });

  it("has a fiction Place at N5 for every N5 Grammar Point", () => {
    const fiction = worlds.filter((w) => w.id !== "everyday" && w.level === "N5").flatMap((w) => w.places);
    const homeless = Object.values(n5).filter((point) => !fiction.some((place) => point.situationTags.every((tag) => place.tags.some((t) => t === tag))));
    expect(homeless.map((point) => point.form)).toEqual([]);
  });

  it("gives every fiction World at least 6 Places", () => {
    expect(worlds.filter((w) => w.id !== "everyday" && w.places.length < 6).map((w) => w.id)).toEqual([]);
  });

  it.each([
    ["World", ids(worlds)],
    ["Place", ids(places)],
    ["Plot Shape", ids(shapes)],
    ["Mood", ids(extras.moods)],
    ["Object", ids(extras.objects)],
    ["Ending", ids(extras.endings)],
  ])("has no %s id twice", (_, all) => {
    expect(repeated(all)).toEqual([]);
  });

  it("names only Genres and Endings that exist", () => {
    expect(worlds.flatMap((w) => w.genres).filter((g) => !ids(GENRES).includes(g))).toEqual([]);
    expect(shapes.flatMap((s) => s.endings).filter((e) => !ids(extras.endings).includes(e))).toEqual([]);
  });

  it("covers every SituationTag with a Place that an N5 Learner can get", () => {
    const tags = new Set(worlds.filter((w) => w.level === "N5").flatMap((w) => w.places.flatMap((p) => p.tags)));
    expect(SITUATION_TAGS.filter((tag) => !tags.has(tag))).toEqual([]);
  });

  it("fits every part into the story of a Batch Text record", () => {
    for (const world of worlds)
      for (const place of world.places) {
        const story = { worldId: world.id, worldDescription: world.description, placeId: place.id, shapeId: shapes[0]!.id, themeWords: world.themeWords, names: [] };
        for (const { text, reading } of names) expect(NewBatchText.shape.story.safeParse({ ...story, names: [{ text, reading }] }).success).toBe(true);
        expect(NewBatchText.shape.story.safeParse(story).error).toBeUndefined();
      }
    const [first] = worlds;
    const base = { worldId: first!.id, worldDescription: first!.description, placeId: places[0]!.id, themeWords: [], names: [] };
    for (const shape of shapes) expect(NewBatchText.shape.story.safeParse({ ...base, shapeId: shape.id }).success).toBe(true);
    for (const [key, list] of [["mood", extras.moods], ["object", extras.objects], ["ending", extras.endings]] as const)
      for (const extra of list) expect(NewBatchText.shape.story.safeParse({ ...base, shapeId: shapes[0]!.id, [key]: extra.description }).success).toBe(true);
  });

  it("starts with 60 names, none twice", () => {
    expect(names).toHaveLength(60);
    expect(repeated(names.map((n) => n.text))).toEqual([]);
  });

  it("reads a Japanese name in hiragana and another name as it is written", () => {
    expect(names.filter((n) => n.style === "japanese" && !/^[ぁ-ゖ]+$/.test(n.reading))).toEqual([]);
    expect(names.filter((n) => n.style !== "japanese" && (n.reading !== n.text || !/^[ァ-ヴー]+$/.test(n.text)))).toEqual([]);
  });

  it("gives everyday life Japanese and katakana names", () => {
    expect(worlds.find((w) => w.id === "everyday")!.nameStyles).toEqual(["japanese", "katakana"]);
  });

  it("has names left for every World after the last 3 texts took 9", () => {
    for (const world of worlds) {
      const initials = new Set(names.filter((n) => world.nameStyles.includes(n.style)).map((n) => n.text[0]));
      expect(initials.size, world.id).toBeGreaterThanOrEqual(12);
    }
  });

  it.each([
    ["name", Name, PARTS.names[0]],
    ["World", World, PARTS.worlds[0]],
    ["Plot Shape", PlotShape, PARTS.shapes[0]],
    ["extras", Extras, PARTS.extras],
  ])("refuses a %s with an unknown key", (_, schema, part) => {
    expect(schema.safeParse(part).success).toBe(true);
    expect(schema.safeParse({ ...part, extra: 1 }).success).toBe(false);
  });
});
