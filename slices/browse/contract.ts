import { z } from "zod";
import { JlptLevel, StudyItemId } from "@ibbun/shared";

export { JlptLevel };

export const BrowseType = z.enum(["grammar_point"]);
export type BrowseType = z.infer<typeof BrowseType>;

export const SEARCH_MAX = 100;

const Text = z.string().max(2_000);
const Rows = 2_000;

export const Summary = z.strictObject({
  id: StudyItemId,
  type: BrowseType,
  level: JlptLevel.nullable(),
  label: Text.min(1),
  reading: Text.nullable(),
  meaning: Text.nullable(),
});
export type Summary = z.infer<typeof Summary>;

export const Mastery = z.enum(["new", "learning", "young", "mature", "relearning"]);
export type Mastery = z.infer<typeof Mastery>;

export const Tile = Summary.extend({ pattern: Text.min(1), mastery: Mastery });
export type Tile = z.infer<typeof Tile>;

export const LevelList = z.strictObject({ level: JlptLevel, items: z.array(Tile).max(Rows) });
export type LevelList = z.infer<typeof LevelList>;

export const SearchResults = z.strictObject({ query: z.string().min(1).max(SEARCH_MAX), items: z.array(Tile).max(Rows) });
export type SearchResults = z.infer<typeof SearchResults>;

export const Credit = z.strictObject({ text: Text, href: z.string().max(2_048).optional() });
export type Credit = z.infer<typeof Credit>;

export const Detail = z.strictObject({
  title: Text.min(1),
  pattern: Text.min(1),
  forms: z.array(z.strictObject({ text: Text, register: z.enum(["casual", "polite"]) })).max(Rows),
  formation: z.array(Text).max(Rows),
  register: z.enum(["casual", "neutral", "polite", "formal"]),
  meaning: Text,
  japaneseExplanation: z.string().max(20_000).nullable(),
  notes: z.string().max(20_000).nullable(),
});
export type Detail = z.infer<typeof Detail>;

export const Example = z.strictObject({
  id: z.string().min(1).max(64),
  text: Text,
  translation: Text.nullable(),
  credits: z.array(Credit).max(Rows),
});
export type Example = z.infer<typeof Example>;

export const Related = z.strictObject({ summary: Summary, note: Text.nullable() });
export type Related = z.infer<typeof Related>;

export const ItemPage = z.strictObject({
  id: StudyItemId,
  level: JlptLevel.nullable(),
  locked: z.boolean(),
  introduced: z.boolean(),
  mastery: Mastery,
  detail: Detail,
  examples: z.array(Example).max(Rows),
  related: z.array(Related).max(Rows),
  credits: z.array(Credit).max(Rows),
});
export type ItemPage = z.infer<typeof ItemPage>;

export const LevelParams = z.strictObject({ level: JlptLevel });
export const ItemParams = z.strictObject({ id: StudyItemId });
export const NoQuery = z.strictObject({});

const SearchText = z
  .string()
  .min(1)
  .max(SEARCH_MAX)
  .refine((s) => s === s.trim(), "must not be blank or start or end with whitespace");
export const SearchQuery = z.strictObject({ q: z.tuple([SearchText]) });
