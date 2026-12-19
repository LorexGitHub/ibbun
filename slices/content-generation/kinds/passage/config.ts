import type { JlptLevel } from "@ibbun/shared";

export const LENGTHS: Record<JlptLevel, { shortest: number; longest: number }> = {
  N5: { shortest: 80, longest: 250 },
  N4: { shortest: 100, longest: 400 },
  N3: { shortest: 100, longest: 550 },
  N2: { shortest: 200, longest: 900 },
  N1: { shortest: 200, longest: 1000 },
};

export const UNLEVELLED_BAND_SIZE = 200;
export const UNLEVELLED_BANDS = 5;

export const CHARACTERS_PER_EARLIER_ITEM = 50;

const BASIC = ["memo", "notice", "email", "diary", "short explanation"] as const;
const N3_TYPES = [...BASIC, "explanation", "short essay (随筆)"] as const;
const ADVANCED = [...N3_TYPES, "commentary (評論)", "argument (主張)"] as const;

export const PASSAGE_TYPES: Record<JlptLevel | "unlevelled", readonly string[]> = {
  N5: BASIC,
  N4: BASIC,
  N3: N3_TYPES,
  N2: ADVANCED,
  N1: ADVANCED,
  unlevelled: ADVANCED,
};

export const LENGTH_TOLERANCE = 0.5;
