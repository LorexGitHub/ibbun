import { z } from "zod";

export const RunReport = z.strictObject({
  id: z.uuid(),
  dataset: z.string().min(1).max(64),
  upstreamVersion: z.string().min(1).max(256),
  status: z.string().min(1).max(64),
  appliedAt: z.string().max(64).nullable(),
  counts: z.record(z.string().max(64), z.number().int().nonnegative()),
  diff: z.strictObject({ added: z.number().int().nonnegative(), changed: z.number().int().nonnegative(), gone: z.number().int().nonnegative() }).nullable(),
  queuePath: z.string().min(1).max(512),
});
export type RunReport = z.infer<typeof RunReport>;

export const RunsResponse = z.strictObject({ runs: z.array(RunReport).max(1000) });
export type RunsResponse = z.infer<typeof RunsResponse>;

export const queuePath = (importRunId: string) => `/admin/content-approval?importRun=${importRunId}`;
