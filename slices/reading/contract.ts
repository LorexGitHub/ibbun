import { z } from "zod";
import { JlptLevel, StudyItemId } from "@ibbun/shared";

export { JlptLevel };

export const TextLevel = z.union([JlptLevel, z.literal("unlevelled")]);
export type TextLevel = z.infer<typeof TextLevel>;

export const Episode = z.strictObject({ id: z.uuid(), episode: z.number().int().positive(), title: z.string(), at: z.string() });
export type Episode = z.infer<typeof Episode>;

export const UnreadEpisode = Episode.extend({ level: TextLevel });
export type UnreadEpisode = z.infer<typeof UnreadEpisode>;

export const EpisodeLists = z.strictObject({
  unread: z.array(UnreadEpisode),
  levels: z.array(z.strictObject({ level: TextLevel, episodes: z.array(Episode) })),
});
export type EpisodeLists = z.infer<typeof EpisodeLists>;

export const GrammarMark = z.strictObject({ id: StudyItemId, kind: z.enum(["batch", "earlier"]) });
export type GrammarMark = z.infer<typeof GrammarMark>;

export const Run = z.strictObject({
  text: z.string(),
  reading: z.string().nullable(),
  wordId: StudyItemId.nullable(),
  grammar: GrammarMark.nullable(),
});
export type Run = z.infer<typeof Run>;

export const SentenceView = z.strictObject({ id: z.uuid(), runs: z.array(Run), translation: z.string().nullable() });
export type SentenceView = z.infer<typeof SentenceView>;

export const Credit = z.strictObject({ text: z.string(), href: z.string().optional() });

export const TextView = z.strictObject({
  passageId: z.uuid(),
  title: z.string(),
  episode: z.strictObject({ level: TextLevel, number: z.number().int().positive() }).nullable(),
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
