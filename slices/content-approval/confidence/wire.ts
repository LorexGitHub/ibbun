import { z } from "zod";
import { readWire, wireOf } from "../src/wire.ts";

export { readWire, wireOf };

export const RANGES = ["7d", "30d"] as const;
export const Range = z.enum(RANGES);
export type Range = z.infer<typeof Range>;

const Count = z.number().int().min(0);
const Share = z.number().min(0).max(1);
const Usd = z.number().min(0).nullable();
const Tokens = z.number().min(0).nullable();

const RoleCost = z.strictObject({ mean: Usd, p90: Usd, inputTokens: Tokens, outputTokens: Tokens });

export const ConfidenceWire = z.strictObject({
  range: Range,
  confidence: z.strictObject({
    texts: Count,
    pending: Count,
    shares: z.strictObject({ high: Share, medium: Share, low: Share }).nullable(),
  }),
  withoutText: Count,
  lowShareThreshold: Share,
  lowOverThreshold: z.boolean(),
  cost: z.strictObject({
    texts: Count,
    unsplitRuns: Count,
    total: z.strictObject({ mean: Usd, p90: Usd }),
    writer: RoleCost,
    reviewer: RoleCost,
  }),
});
export type ConfidenceReport = z.infer<typeof ConfidenceWire>;
