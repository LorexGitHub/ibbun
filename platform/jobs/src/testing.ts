import { randomUUID } from "node:crypto";
import { CreateQueueCommand, DeleteQueueCommand, GetQueueAttributesCommand, SQSClient } from "@aws-sdk/client-sqs";

export type TestQueue = { client: SQSClient; queueUrl: string; deadLetterUrl: string; stop: () => Promise<void> };

// why: as in docker/elasticmq/elasticmq.conf and the AWS stack
export const MAX_RECEIVES = 3;

export const startTestQueue = async (visibilitySeconds: number): Promise<TestQueue> => {
  const client = new SQSClient({ endpoint: "http://localhost:9324", region: "elasticmq", credentials: { accessKeyId: "local", secretAccessKey: "local" } });
  const name = `test-${randomUUID()}`;
  const create = async (QueueName: string, Attributes: Record<string, string> = {}) => {
    const { QueueUrl } = await client.send(new CreateQueueCommand({ QueueName, Attributes }));
    if (!QueueUrl) throw new Error(`ElasticMQ created no queue ${QueueName}`);
    return QueueUrl;
  };
  const deadLetterUrl = await create(`${name}-dead-letters`);
  const { Attributes } = await client.send(new GetQueueAttributesCommand({ QueueUrl: deadLetterUrl, AttributeNames: ["QueueArn"] }));
  const deadLetterTargetArn = Attributes?.QueueArn;
  if (!deadLetterTargetArn) throw new Error("ElasticMQ returned no queue ARN");
  const queueUrl = await create(name, {
    VisibilityTimeout: String(visibilitySeconds),
    RedrivePolicy: JSON.stringify({ deadLetterTargetArn, maxReceiveCount: MAX_RECEIVES }),
  });
  return {
    client,
    queueUrl,
    deadLetterUrl,
    stop: async () => {
      await client.send(new DeleteQueueCommand({ QueueUrl: queueUrl }));
      await client.send(new DeleteQueueCommand({ QueueUrl: deadLetterUrl }));
      client.destroy();
    },
  };
};
