import type { KanjiRecord } from "@ibbun/content-graph/authoring";
import { z } from "zod";
import { parsed } from "../parsed.ts";

const Character = z.strictObject({
  literal: z.string().min(1),
  codepoints: z.array(z.unknown()).optional(),
  radicals: z.array(z.unknown()).optional(),
  misc: z.strictObject({
    grade: z.number().int().nullable(),
    strokeCounts: z.array(z.number().int()).min(1),
    variants: z.array(z.unknown()).optional(),
    frequency: z.number().int().nullable(),
    radicalNames: z.array(z.string()).optional(),
    jlptLevel: z.number().int().nullable().optional(),
  }),
  dictionaryReferences: z.array(z.unknown()).optional(),
  queryCodes: z.array(z.unknown()).optional(),
  readingMeaning: z
    .strictObject({
      groups: z.array(
        z.strictObject({
          readings: z.array(z.strictObject({ type: z.string(), value: z.string(), onType: z.string().nullable().optional(), status: z.string().nullable().optional() })),
          meanings: z.array(z.strictObject({ lang: z.string(), value: z.string() })),
        }),
      ),
      nanori: z.array(z.string()).optional(),
    })
    .nullable(),
});
type Character = z.output<typeof Character>;

const Kanjidic = z.strictObject({
  version: z.string().optional(),
  languages: z.array(z.string()).optional(),
  dictDate: z.string().optional(),
  fileVersion: z.number().int().optional(),
  databaseVersion: z.string().optional(),
  characters: z.array(z.unknown()),
});
const Kradfile = z.strictObject({ version: z.string().optional(), kanji: z.record(z.string(), z.array(z.string())) });

const groups = (c: Character) => (c.readingMeaning ? c.readingMeaning.groups : []);

const readings = (c: Character, type: "ja_on" | "ja_kun") =>
  groups(c).flatMap((g) => g.readings.filter((r) => r.type === type).map((r) => r.value));

const meanings = (c: Character) => groups(c).flatMap((g) => g.meanings.filter((m) => m.lang === "en").map((m) => m.value));

export const parseKanjidic = (kanjidicJson: string, kradfileJson: string): KanjiRecord[] => {
  const { characters } = parsed(Kanjidic, JSON.parse(kanjidicJson), "KANJIDIC2 file");
  const { kanji: components } = parsed(Kradfile, JSON.parse(kradfileJson), "KRADFILE");
  const seen = new Set<string>();
  return characters.map((raw, i) => {
    const c = parsed(Character, raw, `KANJIDIC2 character #${i} is not in the jmdict-simplified format`);
    if (seen.has(c.literal)) throw new Error(`KANJIDIC2 character ${c.literal} appears twice`);
    seen.add(c.literal);
    return {
      key: c.literal,
      meanings: meanings(c),
      onReadings: readings(c, "ja_on"),
      kunReadings: readings(c, "ja_kun"),
      grade: c.misc.grade,
      frequency: c.misc.frequency,
      strokeCount: c.misc.strokeCounts[0]!,
      components: Object.hasOwn(components, c.literal) ? components[c.literal]! : [],
      strokes: [],
    };
  });
};
