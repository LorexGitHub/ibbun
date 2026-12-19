import { createHash, createHmac, type Hash, type Hmac } from "node:crypto";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { SignatureV4 } from "@smithy/signature-v4";
import type { AwsCredentialIdentity, AwsCredentialIdentityProvider, Checksum, SourceData } from "@smithy/types";
import { z } from "zod";
import { costUsd } from "./config.ts";
import type { MantleConfig, ServiceTier } from "./mantle-config.ts";
import { failedCall, LlmError, NO_USAGE, parseJson, parseRequest, shapeAnswer, Tokens, type Llm, type LlmRequest, type LlmResult, type LlmRole, type Spent } from "./llm.ts";

const MAX_ERROR_BODY = 500;
const MAX_CONTENT = 10_000_000;
// why: Bedrock bills the Flex tier at half the Standard rate.
const FLEX_RATE = 0.5;

export type MantleLlmOptions = {
  readonly config: MantleConfig;
  readonly credentials?: AwsCredentialIdentity | AwsCredentialIdentityProvider;
  readonly fetch?: typeof globalThis.fetch;
  readonly now?: () => Date;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
  readonly log?: (line: string) => void;
};

// why: the endpoint sends more fields than ibbun reads; each field it does read is checked.
const ChatAnswer = z.looseObject({
  model: z.string().min(1).max(200),
  choices: z
    .array(
      z.looseObject({
        finish_reason: z.string().max(100).nullable(),
        message: z.looseObject({ content: z.string().max(MAX_CONTENT).nullable() }),
      }),
    )
    .min(1)
    .max(100),
  usage: z.looseObject({ prompt_tokens: Tokens, completion_tokens: Tokens }),
});

export class Sha256 implements Checksum {
  private hash: Hash | Hmac;
  private readonly secret: SourceData | undefined;
  constructor(secret?: SourceData) {
    this.secret = secret;
    this.hash = Sha256.start(secret);
  }
  private static start(secret: SourceData | undefined) {
    return secret === undefined ? createHash("sha256") : createHmac("sha256", secret as string | Uint8Array);
  }
  update(data: Uint8Array | string) {
    this.hash.update(data);
  }
  digest() {
    return Promise.resolve(new Uint8Array(this.hash.digest()));
  }
  reset() {
    this.hash = Sha256.start(this.secret);
  }
}

const withoutThinking = (text: string) => text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/<think>[\s\S]*$/, "");

const jsonObjectIn = (text: string): string | undefined => {
  const open = text.indexOf("{");
  const close = text.lastIndexOf("}");
  return open === -1 || close < open ? undefined : text.slice(open, close + 1);
};

const isThrottled = (status: number, body: string) => status === 429 || /throttl/i.test(body);

const createPost = ({
  config,
  credentials = fromNodeProviderChain(),
  fetch = globalThis.fetch,
  now = () => new Date(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random = Math.random,
}: MantleLlmOptions) => {
  const hostname = `bedrock-mantle.${config.region}.api.aws`;
  const signer = new SignatureV4({ service: "bedrock-mantle", region: config.region, credentials, sha256: Sha256 });
  const { maxAttempts, baseDelayMs } = config.retry;

  const send = async (body: string) => {
    const signed = await signer.sign(
      { method: "POST", protocol: "https:", hostname, path: "/v1/chat/completions", headers: { host: hostname, "content-type": "application/json" }, body },
      { signingDate: now() },
    );
    const { host: _host, ...headers } = signed.headers;
    const response = await fetch(`https://${hostname}${signed.path}`, { method: "POST", headers, body });
    return { ok: response.ok, status: response.status, text: await response.text() };
  };

  return async (model: string, body: string): Promise<string> => {
    for (let attempt = 1; ; attempt += 1) {
      const sent = await send(body);
      if (sent.ok) return sent.text;
      const why = `answered ${sent.status}: ${sent.text.slice(0, MAX_ERROR_BODY)}`;
      if (!isThrottled(sent.status, sent.text)) throw new LlmError(`${model} ${why}`, model, NO_USAGE, 0);
      if (attempt >= maxAttempts) throw new LlmError(`${model} was throttled ${attempt} times, last ${why}`, model, NO_USAGE, 0, true);
      await sleep(random() * baseDelayMs * 2 ** (attempt - 1));
    }
  };
};

const jsonAnswer = (spent: Spent, content: string): unknown => {
  const answer = withoutThinking(content).trim();
  if (answer === "") throw failedCall(spent, "answered with empty content");
  const json = jsonObjectIn(answer);
  const value = json === undefined ? undefined : parseJson(json);
  if (value === undefined) throw failedCall(spent, "answered without a JSON object");
  return value;
};

const readAnswer = <S extends z.ZodType>(model: string, serviceTier: ServiceTier, text: string, output: S): LlmResult<z.output<S>> => {
  const parsed = ChatAnswer.safeParse(parseJson(text));
  if (!parsed.success) throw new LlmError(`${model} sent an unreadable response: ${z.prettifyError(parsed.error)}`, model, NO_USAGE, 0);
  const [choice] = parsed.data.choices;
  const usage = { inputTokens: parsed.data.usage.prompt_tokens, outputTokens: parsed.data.usage.completion_tokens };
  const spent: Spent = { model, usage, costUsd: costUsd(model, usage) * (serviceTier === "flex" ? FLEX_RATE : 1) };

  if (choice?.finish_reason !== "stop") throw failedCall(spent, `stopped with ${choice?.finish_reason}`);
  const value = jsonAnswer(spent, choice.message.content ?? "");
  return shapeAnswer(spent, value, output);
};

const createRecorder = (config: MantleConfig, log: (line: string) => void) => (role: LlmRole, started: number, outcome: "ok" | "error", spent: Pick<Spent, "usage" | "costUsd">) =>
  log(
    JSON.stringify({
      event: "llm.call",
      outcome,
      model: config[role].model,
      role,
      serviceTier: config[role].serviceTier,
      inputTokens: spent.usage.inputTokens,
      outputTokens: spent.usage.outputTokens,
      costUsd: spent.costUsd,
      latencyMs: Date.now() - started,
    }),
  );

export const createMantleLlm = (options: MantleLlmOptions): Llm => {
  const { config, log = (line) => console.info(line) } = options;
  const post = createPost(options);
  const record = createRecorder(config, log);

  const request = async <S extends z.ZodType>(role: LlmRole, input: LlmRequest<S>) => {
    const { system, prompt, output, maxTokens = config.maxTokens } = parseRequest(input);
    const { model, serviceTier } = config[role];
    const body = JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      max_tokens: maxTokens,
      temperature: config.temperature,
      service_tier: serviceTier,
    });
    return readAnswer(model, serviceTier, await post(model, body), output);
  };

  const call = async <S extends z.ZodType>(role: LlmRole, input: LlmRequest<S>) => {
    const started = Date.now();
    try {
      const result = await request(role, input);
      record(role, started, "ok", result);
      return result;
    } catch (error) {
      record(role, started, "error", error instanceof LlmError ? error : { usage: NO_USAGE, costUsd: 0 });
      throw error;
    }
  };

  return { generate: (input) => call("generator", input), review: (input) => call("reviewer", input) };
};
