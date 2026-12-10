import type { Water } from "@ibbun/ui";

/** Reading's tides (ADR 0024): while a text is open the text stays dry above a low band of 8–15% of the height, which rises a little as the Learner reads. */
export const READING_TIDES = { low: 0.08, high: 0.15 } as const;
export const readingWater = (share: number): Water => ({
  ...READING_TIDES,
  at: share,
});

/** How far through the text the Learner is: 0 at the top and 1 at the foot. A text that fits needs no scrolling, so it is read from the start. */
export type Scrolled = { top: number; height: number; visible: number };

/** Close enough to the foot that the ending is in reach. */
const END_REACH = 24;

export const shareOf = ({ top, height, visible }: Scrolled) => {
  const far = height - visible;
  return far <= 0 ? 0 : Math.min(1, Math.max(0, top / far));
};

/** The ending counts as reached once the foot is within reach, and always for a text that fits. */
export const reachedEnd = ({ top, height, visible }: Scrolled) =>
  height - visible - top <= END_REACH;

/** Space kept between a tapped word and the water that carries its gloss: the clamp's own room plus a wave's swing. */
export const DRY_ROOM = 48;

/** How far to scroll so a tapped word stays on dry land above the gloss: 0 when the water would not cover it. */
export const scrollToDry = ({
  wordBottom,
  glossTop,
}: {
  wordBottom: number;
  glossTop: number;
}) => Math.max(0, wordBottom - (glossTop - DRY_ROOM));
