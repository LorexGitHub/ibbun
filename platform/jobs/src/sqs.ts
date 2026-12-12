import { DeleteMessageBatchCommand, ReceiveMessageCommand, SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { Cron } from "croner";
import { z } from "zod";
import { assertCron, type JobContract, type JobHandler, type Jobs } from "./contract.ts";
import { messageBody, runRecords } from "./records.ts";

export type SqsJobsOptions = {
  readonly client: SQSClient;
  // why: the queue's redrive policy moves a job to the dead-letter queue after 3 receives
  readonly queueUrl: string;
  readonly waitSeconds?: number;
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type Queue = { readonly client: SQSClient; readonly queueUrl: string; readonly waitSeconds: number };

const receiveAndRun = async ({ client, queueUrl, waitSeconds }: Queue, handlers: ReadonlyMap<string, JobHandler>, signal: AbortSignal) => {
  const command = new ReceiveMessageCommand({ QueueUrl: queueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: waitSeconds });
  const { Messages = [] } = await client.send(command, { abortSignal: signal });
  const records = Messages.map((m) => {
    if (!m.MessageId || m.Body === undefined || !m.ReceiptHandle) throw new Error("jobs: the queue returned a message without an id, body or receipt handle");
    return { messageId: m.MessageId, body: m.Body, receipt: m.ReceiptHandle };
  });
  const failed = new Set(await runRecords(handlers, records));
  const done = records.filter((r) => !failed.has(r.messageId));
  if (done.length === 0) return;
  const entries = done.map((r, i) => ({ Id: String(i), ReceiptHandle: r.receipt }));
  await client.send(new DeleteMessageBatchCommand({ QueueUrl: queueUrl, Entries: entries }));
};

const startPolling = (queue: Queue, handlers: ReadonlyMap<string, JobHandler>) => {
  const abort = new AbortController();
  const loop = async () => {
    while (!abort.signal.aborted) {
      await receiveAndRun(queue, handlers, abort.signal).catch(async (error) => {
        if (abort.signal.aborted) return;
        console.error("jobs: receiving from the queue failed:", error);
        await pause(1000);
      });
    }
  };
  const done = loop();
  return () => (abort.abort(), done);
};

export const createSqsJobs = ({ client, queueUrl, waitSeconds = 20 }: SqsJobsOptions): Jobs => {
  if (!Number.isInteger(waitSeconds) || waitSeconds < 0 || waitSeconds > 20) throw new Error("jobs: waitSeconds must be an integer from 0 to 20");
  const handlers = new Map<string, JobHandler>();
  const crons = new Map<string, Cron>();
  let stopPolling: (() => Promise<void>) | undefined;
  const send = async (body: string) => {
    await client.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: body }));
  };

  return {
    async enqueue<S extends z.ZodType>(contract: JobContract<S>, payload: z.input<S>) {
      await send(messageBody(contract, payload));
    },
    async schedule<S extends z.ZodType>(contract: JobContract<S>, cron: string, payload: z.input<S>) {
      assertCron(cron);
      const body = messageBody(contract, payload);
      crons.get(contract.name)?.stop();
      const fire = () => void send(body).catch((error) => console.error(`jobs: scheduling ${contract.name} failed:`, error));
      crons.set(contract.name, new Cron(cron, { timezone: "UTC" }, fire));
    },
    async work(list) {
      for (const h of list) handlers.set(h.contract.name, h);
      stopPolling ??= startPolling({ client, queueUrl, waitSeconds }, handlers);
    },
    async stop() {
      for (const cron of crons.values()) cron.stop();
      crons.clear();
      await stopPolling?.();
      stopPolling = undefined;
    },
  };
};

// why: ElasticMQ accepts any region and credentials; the endpoint is the queue URL's own host
const local = (queueUrl: string) => ({ region: "elasticmq", endpoint: new URL(queueUrl).origin, credentials: { accessKeyId: "local", secretAccessKey: "local" } });

// why: only an amazonaws.com host is AWS; any other queue URL is a local ElasticMQ
const onAws = (queueUrl: string) => /(^|\.)amazonaws\.com(\.cn)?$/.test(new URL(queueUrl).hostname);

export const sqsClientConfig = (queueUrl: string) => (onAws(queueUrl) ? {} : local(queueUrl));

const QueueUrl = z.url({ protocol: /^https?$/ }).max(2048);

const unconfigured = (): Promise<never> => Promise.reject(new Error("JOBS_QUEUE_URL is not set"));

export const createSqsJobsFromEnv = (env: Record<string, string | undefined>): Jobs => {
  const parsedUrl = env.JOBS_QUEUE_URL === undefined ? undefined : QueueUrl.safeParse(env.JOBS_QUEUE_URL);
  if (parsedUrl && !parsedUrl.success) throw new Error(`JOBS_QUEUE_URL: ${z.prettifyError(parsedUrl.error)}`);
  const queueUrl = parsedUrl?.data;
  if (!queueUrl) return { enqueue: unconfigured, schedule: unconfigured, work: unconfigured, stop: async () => {} };
  const client = new SQSClient(sqsClientConfig(queueUrl));
  return createSqsJobs({ client, queueUrl });
};
