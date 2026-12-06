import { z } from "zod";
import { JlptLevel, StudyItemId } from "@ibbun/shared";

export { JlptLevel };

/** The Library holds Grammar Points only (ADR 0019): Words and Kanji are dictionary data, never browsed. */
export const BrowseType = z.enum(["grammar_point"]);
export type BrowseType = z.infer<typeof BrowseType>;

/** One line of a level list or a search result. `level` null means Unlevelled. */
export const Summary = z.object({
  id: StudyItemId,
  type: BrowseType,
  level: JlptLevel.nullable(),
  label: z.string(),
  reading: z.string().nullable(),
  meaning: z.string().nullable(),
});
export type Summary = z.infer<typeof Summary>;

/** Where the Learner stands with a Study Item. One they have not been taught is New. */
export const Mastery = z.enum(["new", "learning", "young", "mature", "relearning"]);
export type Mastery = z.infer<typeof Mastery>;

/** One row of a level list or a search result. */
export const Tile = Summary.extend({ mastery: Mastery });
export type Tile = z.infer<typeof Tile>;

/** `GET /api/browse/levels/:level`: every visible Grammar Point at the level, with the Learner's Mastery of each. */
export const LevelList = z.object({ level: JlptLevel, items: z.array(Tile) });
export type LevelList = z.infer<typeof LevelList>;

/** `GET /api/browse/search?q=`: Grammar Points found by pattern, form or meaning, each with the Learner's Mastery. */
export const SearchResults = z.object({ query: z.string(), items: z.array(Tile) });
export type SearchResults = z.infer<typeof SearchResults>;

/** A credit already computed from Provenance and ready to print (docs/licensing.md). */
export const Credit = z.object({ text: z.string(), href: z.string().optional() });
export type Credit = z.infer<typeof Credit>;

/** What a Grammar Point page shows: `title` is the pattern, `forms` its other shapes. */
export const Detail = z.object({
  title: z.string(),
  forms: z.array(z.object({ text: z.string(), register: z.enum(["casual", "polite"]) })),
  formation: z.array(z.string()),
  register: z.enum(["casual", "neutral", "polite", "formal"]),
  meaning: z.string(),
  japaneseExplanation: z.string().nullable(),
  notes: z.string().nullable(),
});
export type Detail = z.infer<typeof Detail>;

export const Example = z.object({
  id: z.string(),
  text: z.string(),
  translation: z.string().nullable(),
  credits: z.array(Credit),
});
export type Example = z.infer<typeof Example>;

/** A Grammar Point a page links to. `note` says how they differ or compare. */
export const Related = z.object({ summary: Summary, note: z.string().nullable() });
export type Related = z.infer<typeof Related>;

export const ItemPage = z.object({
  id: StudyItemId,
  level: JlptLevel.nullable(),
  /** From `learning-path`'s `isLocked()`. There is no position number: each Learner's order differs. */
  locked: z.boolean(),
  /** Already introduced (by Learn or placement), so Learn now has nothing to offer. */
  introduced: z.boolean(),
  mastery: Mastery,
  detail: Detail,
  examples: z.array(Example),
  related: z.array(Related),
  credits: z.array(Credit),
});
export type ItemPage = z.infer<typeof ItemPage>;

