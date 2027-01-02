import { z } from "zod";
import { JlptLevel, Stories, StudyItemId } from "@ibbun/shared";

export { JlptLevel };

export const TextLevel = z.union([JlptLevel, z.literal("unlevelled")]);
export type TextLevel = z.infer<typeof TextLevel>;

export const Episode = z.strictObject({ id: z.uuid(), episode: z.number().int().positive(), title: z.string(), at: z.string() });
export type Episode = z.infer<typeof Episode>;

export const LevelledEpisode = Episode.extend({ level: TextLevel });
export type LevelledEpisode = z.infer<typeof LevelledEpisode>;

export const CardFace = z.strictObject({ id: StudyItemId, pattern: z.string() });
export type CardFace = z.infer<typeof CardFace>;

export const Lead = z.strictObject({ opening: z.string() });
export type Lead = z.infer<typeof Lead>;

export const SampleStory = z.strictObject({ id: z.uuid(), title: z.string(), level: JlptLevel });
export type SampleStory = z.infer<typeof SampleStory>;

export const EpisodeLists = z.strictObject({
  lead: Lead.nullable(),
  unread: z.array(LevelledEpisode),
  levels: z.array(z.strictObject({ level: TextLevel, episodes: z.array(Episode) })),
  stories: Stories,
  samples: z.array(SampleStory),
});
export type EpisodeLists = z.infer<typeof EpisodeLists>;

export const MetIn = z.strictObject({ texts: z.array(LevelledEpisode) });
export type MetIn = z.infer<typeof MetIn>;

const Occurrence = z.number().int().min(0).max(10_000);

export const GrammarMark = z.strictObject({ id: StudyItemId, kind: z.enum(["batch", "earlier"]), occurrence: Occurrence });
export type GrammarMark = z.infer<typeof GrammarMark>;

export const StoryNote = z.strictObject({ reading: z.string(), meaning: z.string().nullable() });

export const Run = z.strictObject({
  text: z.string(),
  reading: z.string().nullable(),
  wordId: StudyItemId.nullable(),
  grammar: GrammarMark.nullable(),
  story: StoryNote.nullable(),
});
export type Run = z.infer<typeof Run>;

export const SentenceView = z.strictObject({ id: z.uuid(), runs: z.array(Run) });
export type SentenceView = z.infer<typeof SentenceView>;

export const Credit = z.strictObject({ text: z.string(), href: z.string().optional() });

export const ConfidenceLevel = z.enum(["high", "medium", "low"]);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevel>;

export const MarkRequest = z.strictObject({
  grammarPointId: StudyItemId,
  occurrence: Occurrence,
  mark: z.enum(["understood", "not_understood"]),
});
export type MarkRequest = z.infer<typeof MarkRequest>;

export const TextView = z.strictObject({
  batchTextId: z.uuid().nullable(),
  confidence: ConfidenceLevel.nullable(),
  marks: z.array(MarkRequest),
  passageId: z.uuid(),
  title: z.string(),
  episode: z.strictObject({ level: TextLevel, number: z.number().int().positive() }).nullable(),
  cards: z.array(CardFace),
  sentences: z.array(SentenceView),
  credits: z.array(Credit),
});
export type TextView = z.infer<typeof TextView>;

export const ReadResult = z.strictObject({ next: z.uuid().nullable() });
export type ReadResult = z.infer<typeof ReadResult>;

export const LookupRequest = z.strictObject({ kind: z.enum(["word", "grammar_point"]), targetId: StudyItemId, passageId: z.uuid() });
export type LookupRequest = z.infer<typeof LookupRequest>;

export const WordLookup = z.strictObject({
  kind: z.literal("word"),
  label: z.string(),
  reading: z.string().nullable(),
  meanings: z.array(z.string()),
  level: JlptLevel.nullable(),
});
export type WordLookup = z.infer<typeof WordLookup>;

export const GrammarLookup = z.strictObject({
  kind: z.literal("grammar_point"),
  id: StudyItemId,
  pattern: z.string(),
  meaning: z.string(),
  formation: z.array(z.string()),
  met: z.boolean(),
});
export type GrammarLookup = z.infer<typeof GrammarLookup>;

export const LookupView = z.discriminatedUnion("kind", [WordLookup, GrammarLookup]);
export type LookupView = z.infer<typeof LookupView>;
