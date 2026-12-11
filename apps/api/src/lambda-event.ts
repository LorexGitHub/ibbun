import { z } from "zod";

const text = z.string().max(65536);
const headers = z.record(z.string().min(1).max(256), text);

const Http = z.strictObject({
  method: z.enum(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]),
  path: z.string().startsWith("/").max(8192),
  protocol: text.optional(),
  sourceIp: z.string().min(1).max(64),
  userAgent: text.optional(),
});

const RequestContext = z.strictObject({
  accountId: text.optional(),
  apiId: text.optional(),
  authentication: z.null().optional(),
  authorizer: z.unknown().optional(),
  domainName: z.string().min(1).max(256),
  domainPrefix: text.optional(),
  http: Http,
  requestId: text.optional(),
  routeKey: text.optional(),
  stage: text.optional(),
  time: text.optional(),
  timeEpoch: z.number().optional(),
});

export const FunctionUrlEvent = z.strictObject({
  version: z.literal("2.0"),
  routeKey: text.optional(),
  rawPath: z.string().startsWith("/").max(8192),
  rawQueryString: z.string().max(65536),
  cookies: z.array(text).max(256).optional(),
  headers,
  queryStringParameters: z.record(z.string(), text).optional(),
  requestContext: RequestContext,
  body: z.string().max(2 * 1024 * 1024).optional(),
  pathParameters: z.record(z.string(), text).optional(),
  isBase64Encoded: z.boolean(),
  stageVariables: z.record(z.string(), text).optional(),
});

export type FunctionUrlEvent = z.infer<typeof FunctionUrlEvent>;
