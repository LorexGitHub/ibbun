import { z } from "zod";

export type Id<Brand extends string> = string & z.BRAND<Brand>;

const CANONICAL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const idSchema = <Brand extends string>(_brand: Brand) =>
  z.string().length(36).regex(CANONICAL_UUID).brand<Brand>();

export const LearnerId = idSchema("LearnerId");
export type LearnerId = z.infer<typeof LearnerId>;

export const StudyItemId = idSchema("StudyItemId");
export type StudyItemId = z.infer<typeof StudyItemId>;

export const MAX_ID_LIST = 500;

export const idListSchema = <S extends z.ZodType<string>>(id: S, max: number = MAX_ID_LIST) =>
  z.array(id).min(1).max(max);
