import type { WordRecord } from "@ibbun/content-graph/authoring";
import { z } from "zod";
import { parsed } from "../parsed.ts";

const Form = z.strictObject({ common: z.boolean(), text: z.string().min(1), tags: z.array(z.string()).optional(), appliesToKanji: z.array(z.string()).optional() });
const Sense = z.strictObject({
  misc: z.array(z.string()),
  partOfSpeech: z.array(z.string()),
  gloss: z.array(z.strictObject({ lang: z.string(), text: z.string(), gender: z.string().nullable().optional(), type: z.string().nullable().optional() })),
  appliesToKanji: z.array(z.string()).optional(),
  appliesToKana: z.array(z.string()).optional(),
  related: z.array(z.unknown()).optional(),
  antonym: z.array(z.unknown()).optional(),
  field: z.array(z.string()).optional(),
  dialect: z.array(z.string()).optional(),
  info: z.array(z.string()).optional(),
  languageSource: z.array(z.unknown()).optional(),
});
const Entry = z.strictObject({ id: z.string().min(1), kanji: z.array(Form), kana: z.array(Form).min(1), sense: z.array(Sense).min(1) });
const Dictionary = z.strictObject({
  version: z.string().optional(),
  languages: z.array(z.string()).optional(),
  commonOnly: z.boolean().optional(),
  dictDate: z.string().optional(),
  dictRevisions: z.array(z.string()).optional(),
  tags: z.record(z.string(), z.string()).optional(),
  words: z.array(z.unknown()),
});

const priorityTags = (entry: z.output<typeof Entry>): string[] =>
  [...entry.kanji, ...entry.kana].some((form) => form.common) ? ["common"] : [];

const formsOf = (entry: z.output<typeof Entry>): string[] => [...new Set(entry.kanji.map((f) => f.text.normalize("NFKC")))];

const record = (entry: z.output<typeof Entry>): WordRecord => ({
  key: entry.id,
  forms: formsOf(entry),
  readings: entry.kana.map((f) => ({ text: f.text, pitchAccent: null })),
  senses: entry.sense.map((s) => ({ partsOfSpeech: s.partOfSpeech, glosses: s.gloss.filter((g) => g.lang === "eng").map((g) => g.text) })),
  priorityTags: priorityTags(entry),
  usuallyKana: entry.kanji.length > 0 && entry.sense.every((s) => s.misc.includes("uk")),
});

export const parseJmdict = (json: string): WordRecord[] => {
  const { words } = parsed(Dictionary, JSON.parse(json), "JMdict file");
  const seen = new Set<string>();
  return words.map((raw, i) => {
    const entry = parsed(Entry, raw, `JMdict entry #${i} is not in the jmdict-simplified format`);
    if (seen.has(entry.id)) throw new Error(`JMdict entry ${entry.id} appears twice`);
    seen.add(entry.id);
    return record(entry);
  });
};
