import type { JlptLevel } from "@ibbun/shared";
import type { Licence, Token } from "../../schema.ts";

export type WordRecord = {
  key: string;
  forms: string[];
  readings: { text: string; pitchAccent: number[] | null }[];
  senses: { partsOfSpeech: string[]; glosses: string[] }[];
  priorityTags: string[];
  usuallyKana: boolean;
};

export type KanjiRecord = {
  key: string;
  meanings: string[];
  onReadings: string[];
  kunReadings: string[];
  grade: number | null;
  frequency: number | null;
  strokeCount: number;
  components: string[];
  strokes: string[];
};

export type KanjiStrokesRecord = { key: string; strokes: string[] };

export type SentenceLink = { entry: string | null; form: string; reading: string | null; sense: number | null; start: number; end: number };

export type SentenceRecord = {
  key: string;
  text: string;
  translationEn: string;
  tokens: Token[];
  links?: SentenceLink[];
  author: string | null;
  licence: Extract<Licence, "cc-by-2.0-fr" | "cc0">;
};

export type KanjiLevelRecord = { key: string; level: JlptLevel };

export type WiktionaryRecord = { key: string; title: string; text: string };

export type WordLevelRecord = { key: string; level: JlptLevel };

export type UnidicRecord = { key: string; form: string; reading: string; pitchAccent: number[] };

export type Records = {
  jmdict: WordRecord;
  kanjidic: KanjiRecord;
  kanjivg: KanjiStrokesRecord;
  tatoeba: SentenceRecord;
  tanos: KanjiLevelRecord;
  yomitan: WordLevelRecord;
  "wiktionary-ja": WiktionaryRecord;
  unidic: UnidicRecord;
};
export type Dataset = keyof Records;

export type Run = { upstreamVersion: string; checksum: string };

export type Breaker = {
  maxChangedShare: number;
  maxExamplesRedrafted: number;
  maxLevelChanges: number;
};

export const DEFAULT_BREAKER: Breaker = { maxChangedShare: 0.005, maxExamplesRedrafted: 50, maxLevelChanges: 100 };

export type SnapshotOptions = {
  breaker?: Breaker;
  release?: boolean;
  senseThreshold?: number;
};

export const COUNT_KEYS = [
  "added",
  "changed",
  "retired",
  "superseded",
  "staleOverrides",
  "orphanedOverrides",
  "examplesRedrafted",
  "approvedExamplesRedrafted",
  "unmatchedSenses",
  "suspended",
  "levelsChanged",
  "retiredLevelledWithoutSuccessor",
] as const;
export type Counts = Record<(typeof COUNT_KEYS)[number], number>;

export type SnapshotReport = {
  importRunId: string;
  status: "applied" | "breaker tripped" | "unchanged";
  counts: Counts;
  tripped: string[];
  notes?: string[];
};
