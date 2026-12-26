import { z } from "zod";
import { JLPT_LEVELS } from "@ibbun/shared";
import type { Source } from "../../server/source.ts";
import { parsed } from "../parsed.ts";
import file from "./kanji-levels.json" with { type: "json" };

export const SNAPSHOT = "20200117222855";

const Kanji = z.string().max(2000).regex(/^\p{Script=Han}+$/u, "must hold only Kanji");
const KanjiLevels = z
  .strictObject({ N5: Kanji, N4: Kanji, N3: Kanji, N2: Kanji, N1: Kanji })
  .refine((lists) => {
    const all = Object.values(lists).flatMap((list) => [...list]);
    return new Set(all).size === all.length;
  }, "must not repeat a Kanji");

export const readKanjiLevels = (lists: unknown) => {
  const levels = parsed(KanjiLevels, lists, "kanji-levels.json");
  return JLPT_LEVELS.flatMap((level) => [...levels[level]].map((key) => ({ key, level })));
};

export const tanosSource = (): Source<"tanos"> => ({
  dataset: "tanos",
  latest: async () => SNAPSHOT,
  download: async () => [{ name: "kanji-levels.json", bytes: new TextEncoder().encode(JSON.stringify(file)) }],
  // why: older raw files hold this snapshot as HTML pages, so the files are not read back
  parse: () => readKanjiLevels(file),
});
