import { z } from "zod";
import { JlptLevel, StudyItemId } from "@ibbun/shared";

export { JlptLevel };

/** A batch's level, Unlevelled counting as hardest (batch-text.md). */
export const TextLevel = z.union([JlptLevel, z.literal("unlevelled")]);
export type TextLevel = z.infer<typeof TextLevel>;

/** One Batch Text, as a line of a list. */
export const Episode = z.object({ id: z.uuid(), episode: z.number().int().positive(), title: z.string(), at: z.string() });
export type Episode = z.infer<typeof Episode>;

/** An Unread Batch Text carries its level, since it is listed apart from the levels. */
export const UnreadEpisode = Episode.extend({ level: TextLevel });
export type UnreadEpisode = z.infer<typeof UnreadEpisode>;

/**
 * `GET /api/reading/episodes`: the Learner's ready Batch Texts. Unread ones come first, oldest first;
 * the ones already read are earlier episodes, one list per level, in episode order (batch-text.md#reading-screen).
 */
export const EpisodeLists = z.object({
  unread: z.array(UnreadEpisode),
  levels: z.array(z.object({ level: TextLevel, episodes: z.array(Episode) })),
});
export type EpisodeLists = z.infer<typeof EpisodeLists>;

/** A Grammar Point a run belongs to: of this Batch Text's batch, or one the text brings back from an earlier batch. */
export const GrammarMark = z.object({ id: StudyItemId, kind: z.enum(["batch", "earlier"]) });
export type GrammarMark = z.infer<typeof GrammarMark>;

/** A run of a Sentence. `reading` is set only where the Learner's furigana setting asks for it. */
export const Run = z.object({
  text: z.string(),
  reading: z.string().nullable(),
  /** The Word a tap looks up; null for particles, punctuation and Words nobody linked. */
  wordId: StudyItemId.nullable(),
  /** The Grammar Point the run is part of; a tap on it opens the Grammar Point, not the Word. */
  grammar: GrammarMark.nullable(),
});
export type Run = z.infer<typeof Run>;

export const SentenceView = z.object({ id: z.uuid(), runs: z.array(Run), translation: z.string().nullable() });
export type SentenceView = z.infer<typeof SentenceView>;

export const Credit = z.object({ text: z.string(), href: z.string().optional() });

/** `GET /api/reading/batch-texts/:id` and `GET /api/reading/passages/:id`. */
export const TextView = z.object({
  /** The Reading Passage; a Lookup names it. */
  passageId: z.uuid(),
  title: z.string(),
  /** Set for a Batch Text; null for a plain Reading Passage. */
  episode: z.object({ level: TextLevel, number: z.number().int().positive() }).nullable(),
  sentences: z.array(SentenceView),
  credits: z.array(Credit),
});
export type TextView = z.infer<typeof TextView>;

/** `POST /api/reading/batch-texts/:id/read`: the next Unread text, or null when there is none, so Done for now goes to Today. */
export const ReadResult = z.object({ next: z.uuid().nullable() });
export type ReadResult = z.infer<typeof ReadResult>;

/** `POST /api/reading/lookups`: the Learner tapped a Word or a Grammar Point in a text. Logged, never graded. */
export const LookupRequest = z.object({ kind: z.enum(["word", "grammar_point"]), targetId: StudyItemId, passageId: z.uuid() });
export type LookupRequest = z.infer<typeof LookupRequest>;

export const WordLookup = z.object({
  kind: z.literal("word"),
  label: z.string(),
  reading: z.string().nullable(),
  meanings: z.array(z.string()),
  /** Null for a Word with no JLPT Level. */
  level: JlptLevel.nullable(),
});
export type WordLookup = z.infer<typeof WordLookup>;

export const GrammarLookup = z.object({
  kind: z.literal("grammar_point"),
  id: StudyItemId,
  /** The pattern, as the Grammar Point is titled. */
  pattern: z.string(),
  meaning: z.string(),
  formation: z.array(z.string()),
  /** Whether the Learner has met it in Learn. If not, the card offers Learn now. */
  met: z.boolean(),
});
export type GrammarLookup = z.infer<typeof GrammarLookup>;

export const LookupView = z.discriminatedUnion("kind", [WordLookup, GrammarLookup]);
export type LookupView = z.infer<typeof LookupView>;
