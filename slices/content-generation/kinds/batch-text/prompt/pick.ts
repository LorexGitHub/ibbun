import type { BatchText } from "@ibbun/progress";
import type { LearnerId } from "@ibbun/shared";
import type { Parts } from "./parts/index.ts";
import { isFiction, type PartsPick } from "./pick-parts.ts";
import { seededRng, shuffled } from "./rng.ts";
import { GENRES, type Genre } from "./scenes.ts";

export const retell = (story: NonNullable<BatchText["story"]>, parts: Parts): PartsPick | undefined => {
  const world = parts.worlds.find((w) => w.id === story.worldId);
  const place = world?.places.find((p) => p.id === story.placeId);
  const shape = parts.shapes.find((s) => s.id === story.shapeId);
  return world && place && shape && { story, world, place, shape };
};

export const drivesPlot = ({ worldId }: NonNullable<BatchText["story"]>, passageId: string): boolean =>
  isFiction(worldId) && seededRng(`${passageId} drives`)() < 0.5;

export const pickGenre = (learnerId: LearnerId, used: readonly string[], allowed: readonly string[]): Genre => {
  const order = shuffled(GENRES, seededRng(learnerId)).filter((genre) => allowed.includes(genre.id));
  return order.sort((a, b) => used.lastIndexOf(a.id) - used.lastIndexOf(b.id))[0]!;
};
