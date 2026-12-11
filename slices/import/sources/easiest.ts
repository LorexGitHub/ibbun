import { JLPT_LEVELS, type JlptLevel } from "@ibbun/shared";

type RawText = { name: string; text: string };

export const easiestLevels = <I extends { key: string }>(
  files: RawText[],
  fileOf: (level: JlptLevel) => string,
  itemsOf: (file: RawText, level: JlptLevel) => I[],
  collision: (item: I, level: JlptLevel, kept: JlptLevel) => string,
  report: (line: string) => void,
): Map<string, JlptLevel> => {
  const levels = new Map<string, JlptLevel>();
  for (const level of JLPT_LEVELS) {
    const file = files.find((f) => f.name === fileOf(level));
    if (!file) throw new Error(`the raw files hold no ${fileOf(level)}`);
    for (const item of itemsOf(file, level)) {
      const kept = levels.get(item.key);
      if (kept === undefined) levels.set(item.key, level);
      else if (kept !== level) report(collision(item, level, kept));
    }
  }
  return levels;
};
