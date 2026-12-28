import { z } from "zod";
import { parsed } from "../parsed.ts";
import type { JlptLevel } from "@ibbun/shared";

const Example = z.strictObject({ jp: z.string().min(1), romaji: z.string(), en: z.string() });

const Entry = z.strictObject({
  title: z.string().min(1),
  short_explanation: z.string(),
  long_explanation: z.string(),
  formation: z.string(),
  examples: z.array(Example),
});

export type HanabiraPoint = {
  key: string;
  level: JlptLevel;
  title: string;
  meaning: string;
  notes: string;
  formation: string[];
  examples: { text: string; translationEn: string }[];
};

// why: hanabira names this one point in English only, so its card would have nothing in Japanese to print.
const ENGLISH_TITLES: Record<string, string> = { "い-Adjective: Negative Polite Form": "い-Adjective くないです" };

export const japaneseTitle = (title: string): string => {
  const bare = title.replace(/\s*[(（][^()（）]*[)）]\s*$/, "").trim();
  return ENGLISH_TITLES[bare] || bare;
};

const slots = (formation: string): string[] =>
  formation
    .split("+")
    .map((slot) => slot.trim())
    .filter(Boolean);

const point = (level: JlptLevel, index: number, entry: z.output<typeof Entry>): HanabiraPoint => ({
  key: `${level}:${index}`,
  level,
  title: japaneseTitle(entry.title),
  meaning: entry.short_explanation,
  notes: entry.long_explanation,
  formation: slots(entry.formation),
  examples: entry.examples.map(({ jp, en }) => ({ text: jp, translationEn: en })),
});

export const parseHanabira = (level: JlptLevel, json: string): HanabiraPoint[] =>
  parsed(z.array(Entry), JSON.parse(json), `hanabira ${level} grammar file`).map((entry, index) => point(level, index, entry));
