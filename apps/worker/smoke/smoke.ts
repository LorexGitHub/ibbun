import { resolveDatabaseTarget } from "@ibbun/db";
import { DeleteMessageCommand, ReceiveMessageCommand, SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import pg from "pg";
import { z } from "zod";
import { strict } from "../src/strict.ts";

const Env = z.strictObject({
  QUEUE_URL: z.url(),
  LAMBDA_URL: z.url(),
  DATABASE_URL: z.string().min(1),
});
const { QUEUE_URL, LAMBDA_URL, DATABASE_URL } = strict(Env, {
  QUEUE_URL: process.env.QUEUE_URL,
  LAMBDA_URL: process.env.LAMBDA_URL,
  DATABASE_URL: process.env.DATABASE_URL,
});
resolveDatabaseTarget(process.env, { online: false });
const Invocation = z.looseObject({ batchItemFailures: z.array(z.unknown()).optional(), errorMessage: z.string().optional() });
const Queued = z.looseObject({ name: z.string().min(1), payload: z.looseObject({ feedback: z.string().optional() }) });
const Received = z.looseObject({ MessageId: z.string().min(1), Body: z.string().min(1), ReceiptHandle: z.string().min(1) });
const learnerId = "00000257-0000-7000-8000-000000000001";

const sqs = new SQSClient({ region: "eu-central-1", endpoint: new URL(QUEUE_URL).origin, credentials: { accessKeyId: "local", secretAccessKey: "local" } });
const db = new pg.Client(DATABASE_URL);
await db.connect();

const { rows: [point] } = await db.query("update content_graph.grammar_point set matcher_rule = $1 where title = '〜を' returning study_item_id", [{ pattern: [{ lemma: "を" }] }]);
const itemIds = [point.study_item_id];
await db.query("insert into content_graph.source_key (dataset, upstream_key, record_id) values ('hanabira', 'N5:0', $1)", [point.study_item_id]);
await sqs.send(new SendMessageCommand({
  QueueUrl: QUEUE_URL,
  MessageBody: JSON.stringify({ name: "batch-text.generate", payload: { learnerId, level: "N5", itemIds } }),
}));
console.log(`enqueued batch-text.generate for ${itemIds.length} items`);

const invoke = async (record: { messageId: string; body: string }) => {
  const response = await fetch(`${LAMBDA_URL}/2015-03-31/functions/function/invocations`, { method: "POST", body: JSON.stringify({ Records: [record] }) });
  return strict(Invocation, await response.json());
};

const batchText = async () => {
  const { rows: [text] } = await db.query("select t.passage_id, t.detail, p.approval from progress.texts t join content_graph.reading_passage p on p.id = t.passage_id where t.learner_id = $1 and t.kind = 'batch' and p.approval = 'approved'", [learnerId]);
  return text;
};

const deadline = Date.now() + 120_000;
let found;
while (!(found = await batchText()) && Date.now() < deadline) {
  const { Messages = [] } = await sqs.send(new ReceiveMessageCommand({ QueueUrl: QUEUE_URL, MaxNumberOfMessages: 1, WaitTimeSeconds: 2 }));
  for (const message of Messages) {
    const m = strict(Received, message);
    const { name, payload } = strict(Queued, JSON.parse(m.Body));
    const result = await invoke({ messageId: m.MessageId, body: m.Body });
    console.log(`lambda ran ${name}: ${JSON.stringify(result)}${payload.feedback ? ` after feedback: ${payload.feedback}` : ""}`);
    if (!result.errorMessage && !result.batchItemFailures?.length) await sqs.send(new DeleteMessageCommand({ QueueUrl: QUEUE_URL, ReceiptHandle: m.ReceiptHandle }));
  }
}
await db.end();
if (!found) throw new Error("no Batch Text reached the Learner");
console.log(`Batch Text shown: ${JSON.stringify(found)}`);
