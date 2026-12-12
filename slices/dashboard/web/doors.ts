import type { JlptLevel } from "@ibbun/shared";
import type { LevelPage } from "../contract.ts";

const slug = (level: JlptLevel) => level.toLowerCase();

export const levelHref = (level: JlptLevel) => `/level/${slug(level)}`;

export type Door = { label: string; glyph: string; href: string; note: string };

export const levelDoors = (page: LevelPage): Door[] => {
  const toLearn = page.grammarPoint.total - page.grammarPoint.known;
  const at = `?level=${slug(page.level)}`;
  return [
    { label: "Reviews", glyph: "復", href: `/reviews${at}`, note: page.due ? `${page.due} due` : "nothing due" },
    { label: "Learn", glyph: "新", href: `/learn${at}`, note: toLearn ? `${toLearn} not yet Known` : "all Known" },
    { label: "Reading", glyph: "読", href: `/reading${at}`, note: "Short texts built from what you know" },
    { label: "Placement", glyph: "測", href: `/placement${at}`, note: "Mark what you already know" },
  ];
};
