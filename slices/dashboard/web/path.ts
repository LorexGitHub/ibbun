import type { LevelMastery, Mastery } from "../contract.ts";

export const SETTLED_PERCENT = 90;

export type Stage = "done" | "now" | "next" | "far" | "farther";

export type LevelRow = LevelMastery & { percent: number; stage: Stage };

export const percentKnown = ({ known, total }: Mastery): number => (total === 0 ? 0 : Math.floor((known / total) * 100));

const stageAhead = (distance: number): Stage => (distance === 1 ? "next" : distance === 2 ? "far" : "farther");

export const pathRows = (levels: LevelMastery[]): LevelRow[] => {
  const firstUnsettled = levels.findIndex((l) => percentKnown(l) < SETTLED_PERCENT);
  return levels.map((level, i) => {
    const stage: Stage =
      firstUnsettled < 0 || i < firstUnsettled ? "done" : i === firstUnsettled ? "now" : stageAhead(i - firstUnsettled);
    return { ...level, percent: percentKnown(level), stage };
  });
};

export const levelNote = ({ stage, percent, known, total }: LevelRow): string => {
  if (stage === "done" || stage === "now") return `${percent}% · ${total} items`;
  return known === 0 ? "not started" : `${percent}%`;
};
