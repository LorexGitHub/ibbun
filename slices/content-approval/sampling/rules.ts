import type { SamplingConfig } from "./config.ts";
import type { KindState, Sample } from "./types.ts";

export type Draw = { state: KindState; reason: "calibration" | "random" | null };

export const draw = (state: KindState, version: string, config: SamplingConfig, random: () => number): Draw => {
  const current = state.version === version ? state : { ...state, version, calibrationLeft: config.calibration };
  if (current.calibrationLeft > 0) return { state: { ...current, calibrationLeft: current.calibrationLeft - 1 }, reason: "calibration" };
  return { state: current, reason: random() < config.sampleRate ? "random" : null };
};

const counts = (s: Sample, since: Date | null) =>
  (s.reason === "calibration" || s.reason === "random") && s.status !== "pending" && s.settledAt !== null && (!since || s.settledAt > since);

export const latestVerdicts = (samples: Sample[], state: KindState, window: number): boolean[] =>
  samples
    .filter((s) => counts(s, state.resumedAt))
    .sort((a, b) => a.settledAt!.getTime() - b.settledAt!.getTime())
    .slice(-window)
    .map((s) => s.status === "rejected");

export const errorRate = (rejections: boolean[]): number => (rejections.length ? rejections.filter(Boolean).length / rejections.length : 0);

export const exceedsThreshold = (rejections: boolean[], config: SamplingConfig): boolean => errorRate(rejections) > config.errorThreshold;
