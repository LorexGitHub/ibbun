import type { Water } from "@ibbun/ui";

export const READING_TIDES = { low: 0.08, high: 0.15 } as const;
export const readingWater = (share: number): Water => ({
  ...READING_TIDES,
  at: share,
});

export type Scrolled = { top: number; height: number; visible: number };

const END_REACH = 24;

export const shareOf = ({ top, height, visible }: Scrolled) => {
  const far = height - visible;
  return far <= 0 ? 0 : Math.min(1, Math.max(0, top / far));
};

export const reachedEnd = ({ top, height, visible }: Scrolled) =>
  height - visible - top <= END_REACH;

export const DRY_ROOM = 48;

export const scrollToDry = ({
  wordBottom,
  glossTop,
}: {
  wordBottom: number;
  glossTop: number;
}) => Math.max(0, wordBottom - (glossTop - DRY_ROOM));
