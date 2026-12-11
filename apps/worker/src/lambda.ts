import { SSMClient } from "@aws-sdk/client-ssm";
import { createDb } from "@ibbun/db";
import { sqsHandler, type SqsBatchResponse } from "@ibbun/jobs";
import { parseConfig } from "./config.ts";
import { parseSqsEvent } from "./sqs-event.ts";
import { ssmParameters, withSecrets } from "./secrets.ts";
import { jobHandlers } from "./worker.ts";
import { slices } from "./slices.generated.ts";

// why: secrets come from SSM once per cold start, into the environment the slices' clients read
Object.assign(process.env, await withSecrets(process.env, ssmParameters(new SSMClient({}))));

const { DATABASE_URL } = parseConfig(process.env);

// why: one job runs per invocation and Aurora's connection limit is shared
const run = sqsHandler(await jobHandlers(slices, { db: createDb(DATABASE_URL, { max: 2 }), sessions: { resolve: async () => null } }));

export const handler = async (event: unknown): Promise<SqsBatchResponse> => {
  const { valid, rejected } = parseSqsEvent(event);
  const ran = valid.length > 0 ? await run({ Records: valid }) : { batchItemFailures: [] };
  return { batchItemFailures: [...rejected.map((itemIdentifier) => ({ itemIdentifier })), ...ran.batchItemFailures] };
};
