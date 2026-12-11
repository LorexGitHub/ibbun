import type { JlptLevel } from "@ibbun/shared";
import { PASSAGE_TYPES } from "../reading-passage/config.ts";
import { earlierItemCount, targetLength } from "../reading-passage/plan-numbers.ts";
import { LENGTH_SHARE, type Length } from "./config.ts";

export type Shape = { size: number; type: string; weakest: number };

const ANY = "any";

export const passageShape = (level: JlptLevel, length: Length, type: string): Shape => {
  const size = targetLength(level, LENGTH_SHARE[length]);
  return { size, type: type === ANY ? `one of ${PASSAGE_TYPES[level].join(", ")}` : `a ${type}`, weakest: earlierItemCount(size) };
};
