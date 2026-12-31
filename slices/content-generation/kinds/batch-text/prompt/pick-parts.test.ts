import { NewBatchText, type BatchText } from "@ibbun/progress";
import { compareLevels } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { PARTS, type Name, type Parts, type Place, type World } from "./parts/index.ts";
import { pickParts } from "./pick-parts.ts";
import type { SituationTag } from "./points.ts";
import { seededRng } from "./rng.ts";

type Story = NonNullable<BatchText["story"]>;
type Asked = Partial<Omit<Parameters<typeof pickParts>[0], "rng">>;

const pick = (seed: number, asked: Asked = {}) =>
  pickParts({ points: [], level: "N1", target: 200, history: [], parts: PARTS, rng: seededRng(`s${seed}`), ...asked });
const over = (seeds: number, asked: Asked = {}) => Array.from({ length: seeds }, (_, seed) => pick(seed, asked));
const seen = (values: string[]) => [...new Set(values)].sort();

const past = (worldId: string, placeId = "nowhere", shapeId = "no-shape"): Story => ({ worldId, worldDescription: "a world", placeId, shapeId, themeWords: [], names: [] });

const place = (id: string, ...tags: SituationTag[]): Place => ({ id, description: id, tags: tags.length ? tags : ["places"] });
const world = (id: string, places: Place[] = [place(`${id}-place`)], level: World["level"] = "N5"): World => ({ id, level, description: id, themeWords: [], nameStyles: ["japanese"], genres: ["story"], places });
const parts = (...worlds: World[]): Parts => ({ ...PARTS, worlds });

const fictionIds = PARTS.worlds.filter((w) => w.id !== "everyday").map((w) => w.id);
const everydayPlaces = PARTS.worlds.find((w) => w.id === "everyday")!.places.map((p) => p.id);

describe("pickParts", () => {
  it("gives the same parts for the same seed", () => {
    for (let seed = 0; seed < 20; seed++) expect(pick(seed)).toEqual(pick(seed));
  });

  it("returns a story that fits a Batch Text record and matches the picked parts", () => {
    for (const { story, world, place, shape } of over(100, { target: 500 })) {
      expect(NewBatchText.shape.story.safeParse(story).error).toBeUndefined();
      expect(story).toMatchObject({ worldId: world.id, worldDescription: world.description, placeId: place.id, shapeId: shape.id, themeWords: world.themeWords });
      expect(story.names.length).toBeGreaterThan(0);
      expect(world.places).toContainEqual(place);
    }
  });

  it("writes about half everyday and half fiction", () => {
    const everyday = over(1000).filter((p) => p.world.id === "everyday").length;
    expect(everyday).toBeGreaterThan(450);
    expect(everyday).toBeLessThan(550);
  });

  it.each([
    [0.4999, false],
    [0.5, true],
  ])("splits the two kinds at one half: %f", (value, everyday) => {
    const { world } = pickParts({ points: [], level: "N1", target: 200, history: [], parts: PARTS, rng: () => value });
    expect(world.id === "everyday").toBe(everyday);
  });

  it.each([
    ["everyday", ["everyday", "everyday"], false],
    ["fiction", ["cosy", "time-loop"], true],
  ])("takes the other kind after two %s texts", (_, worlds, everydayNext) => {
    const picked = over(100, { history: worlds.map((id) => past(id)) });
    expect(picked.filter((p) => (p.world.id === "everyday") !== everydayNext)).toEqual([]);
  });

  it.each([
    ["the two differ", [past("everyday"), past("cosy")]],
    ["the last has no story", [past("everyday"), undefined]],
    ["neither has a story", [undefined, undefined]],
    ["only the earlier ones repeat", [past("cosy"), past("cosy"), past("everyday")]],
  ])("picks either kind when %s", (_, history) => {
    expect(seen(over(100, { history }).map((p) => String(p.world.id === "everyday")))).toEqual(["false", "true"]);
  });

  it.each(["N5", "N4", "N3", "N2", "N1"] as const)("gives a %s text every World up to its level and none harder", (level) => {
    const allowed = PARTS.worlds.filter((w) => compareLevels(w.level, level) <= 0).map((w) => w.id);
    expect(seen(over(1000, { level }).map((p) => p.world.id))).toEqual(allowed.sort());
  });

  it("treats an Unlevelled text as N1", () => {
    expect(over(200, { level: "unlevelled" })).toEqual(over(200, { level: "N1" }));
  });

  it("skips the last 5 fiction Worlds, however many everyday texts lie between", () => {
    const history = fictionIds.slice(0, 6).flatMap((id) => [past(id), past("everyday")]);
    const fiction = over(1000, { history }).map((p) => p.world.id).filter((id) => id !== "everyday");
    expect(seen(fiction)).toEqual(fictionIds.filter((id) => !fictionIds.slice(1, 6).includes(id)).sort());
  });

  it("takes the fiction World used longest ago when all were used recently", () => {
    const history = [past("b"), past("a"), past("c"), past("b"), past("everyday")];
    const some = parts(world("everyday"), world("a"), world("b"), world("c"));
    const fiction = over(100, { history, parts: some }).map((p) => p.world.id).filter((id) => id !== "everyday");
    expect(seen(fiction)).toEqual(["a"]);
  });

  it.each([
    ["no fiction World", parts(world("everyday"), world("hard", undefined, "N1")), "everyday", [past("everyday"), past("everyday")]],
    ["no everyday World", parts(world("cosy")), "cosy", [past("cosy"), past("cosy")]],
  ])("takes the other kind when there is %s at the level", (_, some, only, history) => {
    expect(seen(over(50, { level: "N5", parts: some, history }).map((p) => p.world.id))).toEqual([only]);
  });

  it("takes the Place that fits the most Grammar Points", () => {
    const places = [place("one", "rules"), place("both", "rules", "permission"), place("none")];
    const points = [{ situationTags: ["rules"] as const }, { situationTags: ["permission"] as const }];
    expect(seen(over(50, { points, parts: parts(world("everyday", places)) }).map((p) => p.place.id))).toEqual(["both"]);
  });

  it("skips the last 10 Places before looking at the fit", () => {
    const places = [place("best", "rules"), place("plain"), place("other")];
    const points = [{ situationTags: ["rules"] as const }];
    const only = parts(world("everyday", places));
    const history = [past("everyday", "best")];
    expect(seen(over(100, { points, history, parts: only }).map((p) => p.place.id))).toEqual(["other", "plain"]);
    const longAgo = [...history, ...Array.from({ length: 10 }, () => past("everyday", "plain"))];
    expect(seen(over(50, { points, history: longAgo, parts: only }).map((p) => p.place.id))).toEqual(["best"]);
  });

  it("takes the Place used longest ago when all were used recently", () => {
    const history = [...[...everydayPlaces].reverse().map((id) => past("everyday", id)), undefined];
    const places = over(200, { history }).filter((p) => p.world.id === "everyday").map((p) => p.place.id);
    expect(seen(places)).toEqual([everydayPlaces.at(-1)]);
  });

  it("keeps the only Place of a fiction World", () => {
    const history = [past("cosy", "cosy-place")];
    expect(pick(1, { history, parts: parts(world("cosy")) }).place.id).toBe("cosy-place");
  });

  it("skips the last 2 Plot Shapes", () => {
    const [first, second, third] = PARTS.shapes.map((s) => s.id);
    const history = [past("cosy", "x", first), past("everyday", "x", second), past("cosy", "x", third)];
    expect(seen(over(500, { history }).map((p) => p.shape.id))).toEqual(PARTS.shapes.map((s) => s.id).filter((id) => id !== second && id !== third).sort());
  });

  it("takes the Plot Shape used longest ago when all were used recently", () => {
    const two = { ...PARTS, shapes: PARTS.shapes.slice(0, 2) };
    const history = [past("cosy", "x", two.shapes[1]!.id), past("cosy", "x", two.shapes[0]!.id)];
    expect(seen(over(50, { history, parts: two }).map((p) => p.shape.id))).toEqual([two.shapes[1]!.id]);
  });

  it.each([
    [100, 1],
    [249, 1],
    [250, 2],
    [449, 2],
    [450, 3],
    [900, 3],
  ])("adds extras to a text of %i characters: %i", (target, count) => {
    for (const { story } of over(100, { target })) expect([story.mood, story.object, story.ending].filter((e) => e !== undefined)).toHaveLength(count);
  });

  it("uses every kind of extra", () => {
    const stories = over(100).map((p) => p.story);
    for (const key of ["mood", "object", "ending"] as const) expect(stories.some((s) => s[key] !== undefined)).toBe(true);
  });

  it("gives only Endings on the Plot Shape's list", () => {
    for (const { story, shape } of over(500, { target: 500 })) {
      const listed = PARTS.extras.endings.filter((e) => shape.endings.includes(e.id)).map((e) => e.description);
      expect(listed).toContain(story.ending);
    }
  });

  const named = (...texts: string[]): Story => ({ ...past("everyday"), names: texts.map((text) => ({ text, reading: text })) });
  const listed = (style: Name["style"], ...texts: string[]): Parts => ({ ...parts({ ...world("everyday"), nameStyles: [style] }), names: texts.map((text) => ({ text, reading: `${text}よみ`, style })) });
  const picked = (asked: Asked) => over(200, asked).map((p) => p.story.names.map((n) => n.text));

  it("puts 2 names on an N5 text", () => {
    expect(seen(picked({ level: "N5" }).map((names) => String(names.length)))).toEqual(["2"]);
  });

  it.each(["N4", "N3", "N2", "N1", "unlevelled"] as const)("puts 1 to 3 names on a %s text", (level) => {
    expect(seen(picked({ level }).map((names) => String(names.length)))).toEqual(["1", "2", "3"]);
  });

  it("gives only names of a style the World lists", () => {
    for (const { story, world } of over(500)) {
      const styles = story.names.map(({ text }) => PARTS.names.find((n) => n.text === text)!.style);
      expect(styles.filter((style) => !world.nameStyles.includes(style))).toEqual([]);
    }
  });

  it("copies the text and reading of a name, and nothing else", () => {
    expect(pick(1, { level: "N5", parts: listed("fantasy", "ア", "イ") }).story.names).toEqual(
      expect.arrayContaining([{ text: "ア", reading: "アよみ" }, { text: "イ", reading: "イよみ" }]),
    );
  });

  it("never puts two names with the same first character in one text", () => {
    const some = listed("japanese", "山田", "山本", "佐藤");
    for (const names of picked({ level: "N5", parts: some })) expect(names.filter((n) => n.startsWith("山"))).toHaveLength(1);
  });

  it("skips the names of the last 3 texts, and no older ones", () => {
    const some = listed("japanese", "a", "b", "c", "d", "e", "f");
    const history = [named("a"), named("b"), undefined, named("c", "d")];
    expect(seen(picked({ level: "N5", parts: some, history }).flat())).toEqual(["a", "e", "f"]);
  });

  it("reads past the texts that have no story", () => {
    const history = [past("cosy"), undefined, past("everyday"), undefined];
    const fiction = over(200, { history, level: "N5" }).map((p) => p.world.id);
    expect(seen(fiction)).toEqual(["everyday", "strange-door", "talking-animal"]);
  });
});
