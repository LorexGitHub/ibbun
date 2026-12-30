import { SSMClient } from "@aws-sdk/client-ssm";
import { handle } from "hono/aws-lambda";
import { z } from "zod";
import { createApi } from "./api.ts";
import { behindCloudFront } from "./cloudfront.ts";
import { parseApiConfig } from "./config.ts";
import { FunctionUrlEvent } from "./lambda-event.ts";
import { ssmParameters, withSecrets } from "./secrets.ts";

// why: runs once per cold start, so secrets are read from SSM here and never per request; slices read process.env themselves, so they go there
const env = Object.assign(process.env, await withSecrets(process.env, ssmParameters(new SSMClient({}))));
const config = parseApiConfig(env);
// why: one or two connections per Lambda keep Aurora under its connection limit.
const api = await createApi(config, env, { poolSize: 2 });
const serve = handle(behindCloudFront(config.appUrl, api));

export const handler = async (event: unknown, context: Parameters<typeof serve>[1]) => {
  const parsed = FunctionUrlEvent.safeParse(event);
  if (!parsed.success) {
    return { statusCode: 400, headers: { "content-type": "application/json" }, body: JSON.stringify({ message: z.prettifyError(parsed.error) }) };
  }
  return serve(parsed.data, context);
};
