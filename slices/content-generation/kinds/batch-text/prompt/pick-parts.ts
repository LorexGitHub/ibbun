import type { BatchText } from "@ibbun/progress";
import { compareLevels, type JlptLevel } from "@ibbun/shared";
import type { BatchLevel } from "../../passage/plan-numbers.ts";
import type { Extras, Name, Parts, Place, PlotShape, World } from "./parts/index.ts";
import type { SituationTag } from "./points.ts";
import { pickOne, shuffled, type Rng } from "./rng.ts";

const EVERYDAY = "everyday";
const WORLD_MEMORY = 5;
const PLACE_MEMORY = 10;
const SHAPE_MEMORY = 2;
const NAME_MEMORY = 3;
const TWO_EXTRAS = 250;
const THREE_EXTRAS = 450;

type Story = NonNullable<BatchText["story"]>;
type Needs = { situationTags: readonly SituationTag[] };

const isFiction = (worldId: string) => worldId !== EVERYDAY;

const rested = <T extends { id: string }>(items: readonly T[], used: readonly string[], memory: number): readonly T[] => {
  const recent = used.slice(-memory);
  const fresh = items.filter((item) => !recent.includes(item.id));
  if (fresh.length) return fresh;
  return [...items].sort((a, b) => used.lastIndexOf(a.id) - used.lastIndexOf(b.id)).slice(0, 1);
};

const wantsFiction = (history: readonly (Story | undefined)[], rng: Rng): boolean => {
  const [before, last] = history.slice(-2).map((story) => story && isFiction(story.worldId));
  return before !== undefined && before === last ? !before : rng() < 0.5;
};

const pickWorld = (worlds: readonly World[], level: JlptLevel, fiction: boolean, used: readonly string[], rng: Rng): World => {
  const allowed = worlds.filter((world) => compareLevels(world.level, level) <= 0);
  const ofKind = allowed.filter((world) => isFiction(world.id) === fiction);
  return pickOne(rested(ofKind.length ? ofKind : allowed, used.filter(isFiction), WORLD_MEMORY), rng);
};

const pickPlace = (places: readonly Place[], points: readonly Needs[], used: readonly string[], rng: Rng): Place => {
  const scored = rested(places, used, PLACE_MEMORY).map((place) => ({
    place,
    missed: points.filter((point) => !point.situationTags.every((tag) => place.tags.includes(tag))).length,
  }));
  const fewest = Math.min(...scored.map((s) => s.missed));
  return pickOne(scored.filter((s) => s.missed === fewest), rng).place;
};

const pickExtras = (extras: Extras, shape: PlotShape, target: number, rng: Rng) => {
  const from = { mood: extras.moods, object: extras.objects, ending: extras.endings.filter((e) => shape.endings.includes(e.id)) };
  const count = target >= THREE_EXTRAS ? 3 : target >= TWO_EXTRAS ? 2 : 1;
  const keys = shuffled(["mood", "object", "ending"] as const, rng).slice(0, count);
  return Object.fromEntries(keys.map((key) => [key, pickOne(from[key], rng).description]));
};

const pickNames = (names: readonly Name[], world: World, level: BatchLevel, history: readonly (Story | undefined)[], rng: Rng): Story["names"] => {
  const recent = new Set(history.slice(-NAME_MEMORY).flatMap((story) => (story ? story.names.map((name) => name.text) : [])));
  const free = names.filter((name) => world.nameStyles.includes(name.style) && !recent.has(name.text));
  const distinct = new Map(shuffled(free, rng).map((name) => [name.text[0], name]));
  const count = level === "N5" ? 2 : 1 + Math.floor(rng() * 3);
  return [...distinct.values()].slice(0, count).map(({ text, reading }) => ({ text, reading }));
};

export type PartsRequest = {
  points: readonly Needs[];
  level: BatchLevel;
  target: number;
  history: readonly (Story | undefined)[];
  rng: Rng;
  parts: Parts;
};

export type PartsPick = { story: Story; world: World; place: Place; shape: PlotShape };

export const pickParts = ({ points, level, target, history, rng, parts }: PartsRequest): PartsPick => {
  const told = history.filter((story) => story !== undefined);
  const world = pickWorld(parts.worlds, level === "unlevelled" ? "N1" : level, wantsFiction(history, rng), told.map((s) => s.worldId), rng);
  const place = pickPlace(world.places, points, told.map((s) => s.placeId), rng);
  const shape = pickOne(rested(parts.shapes, told.map((s) => s.shapeId), SHAPE_MEMORY), rng);
  const story = {
    worldId: world.id,
    worldDescription: world.description,
    placeId: place.id,
    shapeId: shape.id,
    ...pickExtras(parts.extras, shape, target, rng),
    themeWords: world.themeWords,
    names: pickNames(parts.names, world, level, history, rng),
  };
  return { story, world, place, shape };
};
