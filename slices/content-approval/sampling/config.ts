export type SamplingConfig = {
  sampleRate: number;
  calibration: number;
  errorWindow: number;
  errorThreshold: number;
};

export const DEFAULT_SAMPLING: SamplingConfig = { sampleRate: 0.05, calibration: 20, errorWindow: 50, errorThreshold: 0.1 };
