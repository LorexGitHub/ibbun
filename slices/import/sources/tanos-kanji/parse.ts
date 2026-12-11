import type { KanjiLevelRecord } from "@ibbun/content-graph/authoring";
import { JLPT_LEVELS, type JlptLevel } from "@ibbun/shared";
import { easiestLevels } from "../easiest.ts";

export const LEVELS: readonly JlptLevel[] = JLPT_LEVELS;
export const fileOf = (level: JlptLevel) => `${level.toLowerCase()}.html`;

const KANJI_CELL = /<tr><td><a[^>]*>([^<]*)<\/a><\/td>/g;

const kanjiOf = (file: { name: string; text: string }): string[] => {
  const cells = [...file.text.matchAll(KANJI_CELL)].map((m) => m[1]!.trim());
  if (cells.length === 0) throw new Error(`${file.name} lists no Kanji`);
  return cells.map((cell, i) => {
    if ([...cell].length !== 1) throw new Error(`${file.name} row #${i + 1} (${JSON.stringify(cell)}) is not one character`);
    return cell;
  });
};

export const parseKanjiLevels = (files: { name: string; text: string }[], report: (line: string) => void): KanjiLevelRecord[] => {
  const levels = easiestLevels(
    files,
    fileOf,
    (file) => kanjiOf(file).map((key) => ({ key })),
    ({ key }, level, kept) => `${key} is also listed at ${level}: kept ${kept}`,
    report,
  );
  return [...levels].map(([key, level]) => ({ key, level }));
};
