import { z } from "zod";
import { JLPT_LEVELS, type JlptLevel } from "@ibbun/shared";
import { parsed } from "../parsed.ts";
import file from "./tanos-points.json" with { type: "json" };

export type TanosEntry = { key: string; level: JlptLevel; title: string };

const TanosPoints = z
  .array(z.strictObject({ key: z.string().regex(/^\d{1,6}$/), level: z.enum(JLPT_LEVELS), title: z.string().max(200).regex(/^\S(.*\S)?$/u) }))
  .min(1)
  .max(2000)
  .refine((points) => new Set(points.map((p) => p.key)).size === points.length, "must not repeat a key");

export const readTanosPoints = (points: unknown): TanosEntry[] => parsed(TanosPoints, points, "tanos-points.json");

export const tanosPoints = (): TanosEntry[] => readTanosPoints(file);
