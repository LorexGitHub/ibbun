import { z } from "zod";

const MAX_RECORDS = 10;
const MAX_BODY_BYTES = 262_144;

const Attributes = z.record(z.string().max(256), z.unknown());

const Record = z.strictObject({
  messageId: z.string().min(1).max(128),
  body: z.string().min(1).max(MAX_BODY_BYTES),
  receiptHandle: z.string().min(1).max(1024).optional(),
  attributes: Attributes.optional(),
  messageAttributes: Attributes.optional(),
  md5OfBody: z.string().max(64).optional(),
  md5OfMessageAttributes: z.string().max(64).optional(),
  eventSource: z.string().max(64).optional(),
  eventSourceARN: z.string().max(2048).optional(),
  awsRegion: z.string().max(32).optional(),
});

const JobMessage = z.strictObject({ name: z.string().min(1).max(200), payload: z.unknown() });

const Event = z.strictObject({ Records: z.array(z.unknown()).min(1).max(MAX_RECORDS) });

// why: reads only the id of a record already rejected, to report it as failed
const RecordId = z.looseObject({ messageId: z.string().min(1).max(128) });

export type ParsedEvent = {
  readonly valid: readonly { messageId: string; body: string }[];
  readonly rejected: readonly string[];
};

const bodyIsJobMessage = (body: string): boolean => {
  try {
    return JobMessage.safeParse(JSON.parse(body)).success;
  } catch {
    return false;
  }
};

export const parseSqsEvent = (event: unknown): ParsedEvent => {
  const envelope = Event.safeParse(event);
  if (!envelope.success) throw new Error(`invalid SQS event:\n${z.prettifyError(envelope.error)}`);
  const valid: { messageId: string; body: string }[] = [];
  const rejected: string[] = [];
  for (const raw of envelope.data.Records) {
    const record = Record.safeParse(raw);
    if (record.success && bodyIsJobMessage(record.data.body)) {
      valid.push({ messageId: record.data.messageId, body: record.data.body });
      continue;
    }
    const id = RecordId.safeParse(raw);
    if (!id.success) throw new Error("invalid SQS event: a record has no messageId to report as failed");
    console.error(`record ${id.data.messageId} rejected:`, record.success ? "body is not a job message" : z.prettifyError(record.error));
    rejected.push(id.data.messageId);
  }
  return { valid, rejected };
};
