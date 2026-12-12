import type { JlptLevel } from "@ibbun/shared";

export type ApprovalConfig = {
  lengthCaps: Record<JlptLevel, number>;
  nearDuplicate: number;
  minConfidence: number;
};

export const DEFAULT_CONFIG: ApprovalConfig = {
  lengthCaps: { N5: 25, N4: 35, N3: 50, N2: 70, N1: 100 },
  nearDuplicate: 0.85,
  minConfidence: 0.7,
};
