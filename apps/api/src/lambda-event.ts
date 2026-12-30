import { z } from "zod";

const text = z.string().max(65536);
const headers = z.record(z.string().min(1).max(256), text);

const Http = z.strictObject({
  method: z.enum(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]),
  path: z.string().startsWith("/").max(8192),
  protocol: text,
  sourceIp: z.string().min(1).max(64),
  userAgent: text,
});

const RequestContext = z.strictObject({
  accountId: text,
  apiId: text,
  authentication: z.null().default(null),
  authorizer: z.looseObject({}).default({}),
  domainName: z.string().min(1).max(256),
  domainPrefix: text,
  http: Http,
  requestId: text,
  routeKey: text,
  stage: text,
  time: text,
  timeEpoch: z.number(),
});

export const FunctionUrlEvent = z.strictObject({
  version: z.literal("2.0"),
  routeKey: text,
  rawPath: z.string().startsWith("/").max(8192),
  rawQueryString: z.string().max(65536),
  cookies: z.array(text).max(256).optional(),
  headers,
  queryStringParameters: z.record(z.string(), text).optional(),
  requestContext: RequestContext,
  body: z.string().max(2 * 1024 * 1024).nullable().default(null),
  pathParameters: z.record(z.string(), text).optional(),
  isBase64Encoded: z.boolean(),
  stageVariables: z.record(z.string(), text).optional(),
});

export type FunctionUrlEvent = z.infer<typeof FunctionUrlEvent>;
