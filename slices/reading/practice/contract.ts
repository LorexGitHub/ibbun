import { z } from "zod";
import { JlptLevel } from "@ibbun/shared";
import { TextView } from "../contract.ts";

export { TextView };

export const TOPICS = ["仕事", "旅行", "学校", "家族", "食事", "買い物", "健康", "趣味"] as const;
export const LENGTHS = ["short", "medium", "exam"] as const;
export const ANY = "any";

const BASIC = ["memo", "notice", "email", "diary", "short explanation"] as const;
const N3_TYPES = [...BASIC, "explanation", "short essay (随筆)"] as const;
const ADVANCED = [...N3_TYPES, "commentary (評論)", "argument (主張)"] as const;

export const PASSAGE_TYPES: Record<JlptLevel, readonly string[]> = { N5: BASIC, N4: BASIC, N3: N3_TYPES, N2: ADVANCED, N1: ADVANCED };

export const PracticeRequest = z
  .strictObject({
    level: JlptLevel,
    passageType: z.string().min(1).max(40),
    length: z.enum(LENGTHS),
    topic: z.enum(TOPICS).optional(),
  })
  .refine((r) => r.passageType === ANY || PASSAGE_TYPES[r.level].includes(r.passageType), { path: ["passageType"] });
export type PracticeRequest = z.infer<typeof PracticeRequest>;

export const PracticeOptions = z.strictObject({
  clearedLevels: z.array(JlptLevel),
  remaining: z.number().int().nonnegative(),
});
export type PracticeOptions = z.infer<typeof PracticeOptions>;

export const PracticeResult = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("ready"), id: z.uuid() }),
  z.strictObject({ status: z.literal("waiting") }),
  z.strictObject({ status: z.literal("limit") }),
  z.strictObject({ status: z.literal("showcase") }),
]);
export type PracticeResult = z.infer<typeof PracticeResult>;

export const LibraryEntry = z.strictObject({
  id: z.uuid(),
  level: JlptLevel,
  passageType: z.string().min(1).max(40),
  length: z.enum(LENGTHS),
  topic: z.string().nullable(),
  at: z.string(),
  title: z.string().nullable(),
});
export type LibraryEntry = z.infer<typeof LibraryEntry>;

export const Library = z.strictObject({ texts: z.array(LibraryEntry) });
export type Library = z.infer<typeof Library>;
