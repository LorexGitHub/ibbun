import { SSMClient } from "@aws-sdk/client-ssm";
import { createDb } from "@ibbun/db";
import { sqsHandler, type SqsBatchResponse } from "@ibbun/jobs";
import { isShowcase } from "@ibbun/shared";
import { parseConfig } from "./config.ts";
import { SHOWCASE_WORKER_SLICES } from "./lambda-config.ts";
import { parseSqsEvent } from "./sqs-event.ts";
import { ssmParameters, withSecrets } from "./secrets.ts";
import { jobHandlers } from "./worker.ts";
import { slices } from "./slices.generated.ts";

// why: secrets come from SSM once per cold start, into the environment the slices' clients read
Object.assign(process.env, await withSecrets(process.env, ssmParameters(new SSMClient({}))));

const { DATABASE_URL } = parseConfig(process.env);

const served = isShowcase(process.env.SHOWCASE) ? slices.filter((slice) => SHOWCASE_WORKER_SLICES.includes(slice.name)) : slices;

// why: one job runs per invocation and the database's connection limit is shared
const run = sqsHandler(await jobHandlers(served, { db: createDb(DATABASE_URL, { max: 2 }), sessions: { resolve: async () => null } }));

export const handler = async (event: unknown): Promise<SqsBatchResponse> => {
  const { valid, rejected } = parseSqsEvent(event);
  const ran = await run({ Records: valid });
  return { batchItemFailures: [...rejected.map((itemIdentifier) => ({ itemIdentifier })), ...ran.batchItemFailures] };
};
