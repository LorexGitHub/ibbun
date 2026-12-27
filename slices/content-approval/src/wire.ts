import { z } from "zod";
import { QUEUE_REASONS } from "@ibbun/content-graph/queue-reasons";
import { SAMPLE_KINDS } from "../sampling/types.ts";

const Uuid = z.uuid();
const Instant = z.iso.datetime();
const Label = z.string().min(1).max(200);

export const QueueItemWire = z.strictObject({
  id: Uuid,
  reason: z.enum(QUEUE_REASONS),
  lane: z.enum(["supervisor", "reviewer"]),
  recordId: Uuid.nullable(),
  importRunId: Uuid.nullable(),
  generationRunId: Uuid.nullable(),
  generationRequestId: Uuid.nullable(),
  detail: z.unknown(),
  resolved: z.boolean(),
  at: Instant,
});
export type QueueItem = z.infer<typeof QueueItemWire>;

export const QueueWire = z.strictObject({ reasons: z.array(z.enum(QUEUE_REASONS)).max(50), entries: z.array(QueueItemWire).max(10_000) });

export const KindReportWire = z.strictObject({
  kind: z.enum(SAMPLE_KINDS),
  paused: z.boolean(),
  calibrationLeft: z.number().int().min(0),
  sampled: z.number().int().min(0),
  errorRate: z.number().min(0).max(1),
});
export type KindReport = z.infer<typeof KindReportWire>;

export const ExpectedVersionWire = z.strictObject({
  id: Uuid,
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
});
export type ExpectedVersion = z.infer<typeof ExpectedVersionWire>;

export const SampleItemWire = z.strictObject({
  id: Uuid,
  kind: z.enum(SAMPLE_KINDS),
  reason: z.enum(["calibration", "random", "held", "re-review"]),
  status: z.enum(["pending", "confirmed", "rejected"]),
  record: z.strictObject({ table: Label, id: Uuid }),
  versions: z.array(ExpectedVersionWire).min(1).max(200),
  model: Label.nullable(),
  rubricVersion: Label.nullable(),
  note: z.string().max(2000).nullable(),
  at: Instant,
  text: z.string().max(100_000),
  translation: z.string().max(100_000).optional(),
});
export type SampleItem = z.infer<typeof SampleItemWire>;

export const SpotChecksWire = z.strictObject({ kinds: z.array(KindReportWire).max(50), samples: z.array(SampleItemWire).max(10_000) });
export const QueuedWire = z.strictObject({ queued: z.number().int().min(0) });

export const readWire = async <S extends z.ZodType>(response: Response, schema: S): Promise<z.output<S> | undefined> => {
  const body: unknown = await response.json().catch(() => undefined);
  const parsed = schema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
};

export const wireOf = async <S extends z.ZodType>(response: Response, schema: S): Promise<z.output<S>> => {
  const body = await readWire(response, schema);
  if (body === undefined) throw new Error(`the response is not the documented shape (status ${response.status})`);
  return body;
};
