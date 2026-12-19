import { z } from "zod";
import { MatcherRule, parseInput, text } from "../../input.ts";
import { matchRule } from "./matcher.ts";
import { fail, type CheckedSentence, type Failure } from "./types.ts";

const BlindSpotSchema = z.strictObject({
  id: text(100),
  grammarPointId: text(100).optional(),
  description: text(200),
  pattern: MatcherRule.shape.pattern,
});

export const BlindSpotsSchema = z
  .array(BlindSpotSchema)
  .max(500)
  .refine((spots) => new Set(spots.map((spot) => spot.id)).size === spots.length, "must not repeat an id");

export type BlindSpot = z.infer<typeof BlindSpotSchema>;

export const parseBlindSpots = (value: unknown): BlindSpot[] => parseInput(BlindSpotsSchema, value, "blind spots");

export const checkBlindSpots = (
  sentences: readonly CheckedSentence[],
  blindSpots: readonly BlindSpot[],
  known: ReadonlySet<string>,
  batch: readonly { id: string }[],
): Failure[] => {
  const inBatch = new Set(batch.map((item) => item.id));
  const active = blindSpots.filter((spot) => spot.grammarPointId === undefined || known.has(spot.grammarPointId) || inBatch.has(spot.grammarPointId));
  return sentences.flatMap((sentence) =>
    active
      .filter((spot) => matchRule({ pattern: spot.pattern }, sentence.tokens).length > 0)
      .map((spot) => fail("blind-spot", `The sentence 「${sentence.text}」 contains a known mistake: ${spot.description}. Rewrite it.`)),
  );
};
