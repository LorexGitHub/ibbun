import { z } from "zod";
import type { JobContract, JobHandler } from "./contract.ts";

export const MAX_BODY_BYTES = 256 * 1024;
export const MAX_NAME_LENGTH = 128;

export const JobName = z.string().min(1).max(MAX_NAME_LENGTH).refine((name) => name.trim() === name && name !== "", "must not be blank or padded");

const Message = z.strictObject({ name: JobName, payload: z.unknown() });

export const messageBody = (contract: JobContract, input: unknown): string => {
  const parsed = contract.payload.safeParse(input);
  if (!parsed.success) throw new Error(`payload for ${contract.name}: ${z.prettifyError(parsed.error)}`);
  const body = JSON.stringify({ name: contract.name, payload: parsed.data });
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw new Error(`job ${contract.name}: message is over ${MAX_BODY_BYTES} bytes`);
  return body;
};

export type QueueRecord = { readonly messageId: string; readonly body: string };

const parseJson = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error("message body is not JSON");
  }
};

export const decodeBody = (handlers: ReadonlyMap<string, JobHandler>, body: string): { handler: JobHandler; payload: unknown } => {
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw new Error(`message is over ${MAX_BODY_BYTES} bytes`);
  const message = Message.safeParse(parseJson(body));
  if (!message.success) throw new Error(`message: ${z.prettifyError(message.error)}`);
  const handler = handlers.get(message.data.name);
  if (!handler) throw new Error(`no handler for job ${message.data.name}`);
  const payload = handler.contract.payload.safeParse(message.data.payload);
  if (!payload.success) throw new Error(`payload for ${message.data.name}: ${z.prettifyError(payload.error)}`);
  return { handler, payload: payload.data };
};

const runRecord = async (handlers: ReadonlyMap<string, JobHandler>, record: QueueRecord) => {
  const { handler, payload } = decodeBody(handlers, record.body);
  await handler.handle(payload);
};

export const runRecords = async (handlers: ReadonlyMap<string, JobHandler>, records: readonly QueueRecord[]): Promise<string[]> => {
  const results = await Promise.allSettled(records.map((record) => runRecord(handlers, record)));
  return records.flatMap((record, i) => {
    const result = results[i]!;
    if (result.status === "fulfilled") return [];
    console.error(`job ${record.messageId} failed:`, result.reason);
    return [record.messageId];
  });
};

export const byName = (handlers: readonly JobHandler[]): Map<string, JobHandler> => new Map(handlers.map((h) => [h.contract.name, h]));

export type SqsEvent = { readonly Records: readonly QueueRecord[] };
export type SqsBatchResponse = { batchItemFailures: { itemIdentifier: string }[] };

export const sqsHandler = (handlers: readonly JobHandler[]) => {
  const named = byName(handlers);
  return async (event: SqsEvent): Promise<SqsBatchResponse> => ({
    batchItemFailures: (await runRecords(named, event.Records)).map((itemIdentifier) => ({ itemIdentifier })),
  });
};
