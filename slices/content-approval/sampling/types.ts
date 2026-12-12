import type { Rec } from "../src/drafts.ts";

export const SAMPLE_KINDS = ["example", "japanese-explanation", "grammar-fields", "reading-passage", "practice-text"] as const;
export type SampleKind = (typeof SAMPLE_KINDS)[number];

export type SampleReason = "calibration" | "random" | "held" | "re-review";
export type SampleStatus = "pending" | "confirmed" | "rejected";

export type Sample = {
  id: string;
  kind: SampleKind;
  reason: SampleReason;
  status: SampleStatus;
  primary: Rec;
  unit: Rec[];
  decisionId: string | null;
  requestId: string | null;
  model: string | null;
  rubricVersion: string | null;
  note: string | null;
  at: Date;
  settledAt: Date | null;
};

export type KindState = {
  kind: SampleKind;
  version: string | null;
  calibrationLeft: number;
  paused: boolean;
  resumedAt: Date | null;
};

export const freshState = (kind: SampleKind): KindState => ({ kind, version: null, calibrationLeft: 0, paused: false, resumedAt: null });

export type SamplingStore = {
  state(kind: SampleKind): Promise<KindState>;
  saveState(state: KindState): Promise<void>;
  add(sample: Sample): Promise<void>;
  get(id: string): Promise<Sample | undefined>;
  list(filter?: { status?: SampleStatus; kind?: SampleKind }): Promise<Sample[]>;
  settle(id: string, status: "confirmed" | "rejected", note: string | null, at: Date): Promise<void>;
};
