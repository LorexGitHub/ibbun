import type { JlptLevel } from "@ibbun/shared";
import { PASSAGE_TYPES } from "../reading-passage/config.ts";
import { earlierItemCount, targetLength } from "../reading-passage/plan-numbers.ts";
import { LENGTH_SHARE, type Length } from "./config.ts";

/** What the prompt asks for: the size and type of the text, and how many weakest Known items to give. */
export type Shape = { size: number; type: string; weakest: number };

const ANY = "any";

/** A passage of the chosen length, in characters, of the chosen JLPT passage type or any of the level's. */
export const passageShape = (level: JlptLevel, length: Length, type: string): Shape => {
  const size = targetLength(level, LENGTH_SHARE[length]);
  return { size, type: type === ANY ? `one of ${PASSAGE_TYPES[level].join(", ")}` : `a ${type}`, weakest: earlierItemCount(size) };
};
