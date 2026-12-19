import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Sha256 } from "./mantle.ts";
import { createLlmFromEnv, createMantleLlm, LlmError, loadMantleConfig, type MantleConfig, type MantleLlmOptions } from "./index.ts";

const Draft = z.strictObject({ sentence: z.string().min(1) });
const draftRequest = { system: "Write one Sentence.", prompt: "Use 猫.", output: Draft };

const CREDENTIALS = { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" };
const NOW = new Date("2026-12-19T10:20:30.000Z");

const config = (patch: Partial<MantleConfig> = {}): MantleConfig => ({ ...loadMantleConfig({}), ...patch });

const answer = (content: string | null, patch: Record<string, unknown> = {}) => ({
  id: "chatcmpl-1",
  object: "chat.completion",
  model: "moonshotai.kimi-k2.5",
  choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }],
  usage: { prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200 },
  ...patch,
});

type Sent = { readonly url: string; readonly headers: Record<string, string>; readonly body: string };

const harness = (replies: ReadonlyArray<{ status: number; body: unknown }>, options: Partial<MantleLlmOptions> = {}) => {
  const sent: Sent[] = [];
  const waits: number[] = [];
  const lines: string[] = [];
  const fetch = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    sent.push({ url, headers: init.headers, body: init.body });
    const reply = replies[Math.min(sent.length, replies.length) - 1];
    if (reply === undefined) throw new Error("no reply scripted");
    return new Response(typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body), { status: reply.status });
  }) as unknown as typeof globalThis.fetch;
  const llm = createMantleLlm({
    config: config(),
    fetch,
    credentials: async () => CREDENTIALS,
    now: () => NOW,
    sleep: async (ms) => void waits.push(ms),
    random: () => 0.5,
    log: (line) => void lines.push(line),
    ...options,
  });
  return { llm, sent, waits, lines };
};

const ok = (content: string, patch: Record<string, unknown> = {}) => ({ status: 200, body: answer(content, patch) });
const DRAFT_JSON = JSON.stringify({ sentence: "猫が魚を食べました。" });

const failure = async (run: Promise<unknown>) => {
  const error = await run.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(LlmError);
  return error as LlmError;
};

describe("createMantleLlm request", () => {
  it("posts chat messages to the Mantle endpoint of the configured Region", async () => {
    const { llm, sent } = harness([ok(DRAFT_JSON)]);
    await llm.generate({ ...draftRequest, maxTokens: 500 });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe("https://bedrock-mantle.eu-north-1.api.aws/v1/chat/completions");
    expect(JSON.parse(sent[0]?.body ?? "")).toEqual({
      model: "moonshotai.kimi-k2.5",
      messages: [
        { role: "system", content: "Write one Sentence." },
        { role: "user", content: "Use 猫." },
      ],
      max_tokens: 500,
      temperature: 0.7,
      service_tier: "default",
    });
  });

  it("falls back to the configured max_tokens and sends the reviewer its own model and tier", async () => {
    const base = loadMantleConfig({});
    const { llm, sent } = harness([ok(DRAFT_JSON, { model: "deepseek.v3.2" })], {
      config: config({ reviewer: { ...base.reviewer, serviceTier: "flex" }, maxTokens: 4000 }),
    });
    await llm.review(draftRequest);
    expect(JSON.parse(sent[0]?.body ?? "")).toMatchObject({ model: "deepseek.v3.2", max_tokens: 4000, service_tier: "flex" });
  });

  it("signs with SigV4 for bedrock-mantle using the credentials and clock it was given", async () => {
    const { llm, sent } = harness([ok(DRAFT_JSON)]);
    await llm.generate(draftRequest);
    const { headers, body }: Sent = sent[0] ?? { url: "", headers: {}, body: "" };
    const authorization = headers["authorization"] ?? headers["Authorization"] ?? "";
    const match = /^AWS4-HMAC-SHA256 Credential=([^,]+), SignedHeaders=([^,]+), Signature=([0-9a-f]{64})$/.exec(authorization);
    expect(match).not.toBeNull();
    const [, scope, signedHeaders = "", signature] = match ?? [];
    expect(scope).toBe("AKIDEXAMPLE/20261219/eu-north-1/bedrock-mantle/aws4_request");
    expect(signedHeaders.split(";")).toEqual(expect.arrayContaining(["host", "x-amz-date"]));

    const lower: Record<string, string> = {
      host: "bedrock-mantle.eu-north-1.api.aws",
      ...Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value])),
    };
    expect(lower["x-amz-date"]).toBe("20261219T102030Z");
    const sha = (text: string) => createHash("sha256").update(text).digest("hex");
    const hmac = (key: string | Buffer, text: string) => createHmac("sha256", key).update(text).digest();
    const canonical = [
      "POST",
      "/v1/chat/completions",
      "",
      ...signedHeaders.split(";").map((name) => `${name}:${(lower[name] ?? "").trim()}`),
      "",
      signedHeaders,
      lower["x-amz-content-sha256"] ?? sha(body),
    ].join("\n");
    const toSign = ["AWS4-HMAC-SHA256", "20261219T102030Z", "20261219/eu-north-1/bedrock-mantle/aws4_request", sha(canonical)].join("\n");
    const key = hmac(hmac(hmac(hmac(`AWS4${CREDENTIALS.secretAccessKey}`, "20261219"), "eu-north-1"), "bedrock-mantle"), "aws4_request");
    expect(signature).toBe(createHmac("sha256", key).update(toSign).digest("hex"));
  });

  it("sends the session token of temporary credentials", async () => {
    const { llm, sent } = harness([ok(DRAFT_JSON)], { credentials: async () => ({ ...CREDENTIALS, sessionToken: "SESSION" }) });
    await llm.generate(draftRequest);
    const names = Object.keys(sent[0]?.headers ?? {}).map((name) => name.toLowerCase());
    expect(names).toContain("x-amz-security-token");
  });

  it("rejects a blank prompt before calling the network", async () => {
    const { llm, sent } = harness([ok(DRAFT_JSON)]);
    await expect(llm.generate({ ...draftRequest, prompt: "   " })).rejects.toThrow("invalid LLM request");
    expect(sent).toHaveLength(0);
  });
});

describe("createMantleLlm answer", () => {
  it("returns the parsed output with usage and a cost at the model's price", async () => {
    const { llm } = harness([ok(DRAFT_JSON)]);
    const result = await llm.generate(draftRequest);
    expect(result.output).toEqual({ sentence: "猫が魚を食べました。" });
    expect(result.model).toBe("moonshotai.kimi-k2.5");
    expect(result.usage).toEqual({ inputTokens: 1000, outputTokens: 200 });
    expect(result.costUsd).toBeCloseTo((1000 * 0.6 + 200 * 3) / 1_000_000, 10);
  });

  it("bills the Flex tier at half the standard rate", async () => {
    const base = loadMantleConfig({});
    const { llm } = harness([ok(DRAFT_JSON)], { config: config({ generator: { ...base.generator, serviceTier: "flex" } }) });
    const result = await llm.generate(draftRequest);
    expect(result.costUsd).toBeCloseTo((1000 * 0.6 + 200 * 3) / 2_000_000, 10);
  });

  it("strips think blocks and fences before reading the JSON object", async () => {
    const content = `<think>maybe {"sentence": "draft"} first</think>\n\`\`\`json\n${DRAFT_JSON}\n\`\`\``;
    const { llm } = harness([ok(content)]);
    expect((await llm.generate(draftRequest)).output).toEqual({ sentence: "猫が魚を食べました。" });
  });

  it("throws an LlmError that still reports the spend when the JSON is invalid", async () => {
    const { llm } = harness([ok("{not json}")]);
    const error = await failure(llm.generate(draftRequest));
    expect(error).toMatchObject({ model: "moonshotai.kimi-k2.5", usage: { inputTokens: 1000, outputTokens: 200 }, retryable: false });
    expect(error.costUsd).toBeGreaterThan(0);
  });

  it("throws when the model only thinks and never answers", async () => {
    const { llm } = harness([ok("<think>still thinking")]);
    expect((await failure(llm.generate(draftRequest))).usage.outputTokens).toBe(200);
  });

  it("throws when the answer holds no JSON object", async () => {
    const { llm } = harness([ok("I cannot help with that.")]);
    expect((await failure(llm.generate(draftRequest))).message).toContain("without a JSON object");
  });

  it("throws on empty content", async () => {
    const { llm } = harness([ok("")]);
    expect((await failure(llm.generate(draftRequest))).message).toContain("empty");
  });

  it("throws on null content", async () => {
    const { llm } = harness([{ status: 200, body: answer(null) }]);
    expect((await failure(llm.generate(draftRequest))).message).toContain("unreadable response");
  });

  it("reads the object around stray braces and prose", async () => {
    const { llm } = harness([ok(`} stray ${DRAFT_JSON} trailing {`)]);
    expect((await llm.generate(draftRequest)).output).toEqual({ sentence: "猫が魚を食べました。" });
    const { llm: tidy } = harness([ok(`Here it is: ${DRAFT_JSON} Done.`)]);
    expect((await tidy.generate(draftRequest)).output).toEqual({ sentence: "猫が魚を食べました。" });
  });

  it("throws when the JSON is outside the requested shape", async () => {
    const { llm } = harness([ok(JSON.stringify({ other: 1 }))]);
    const error = await failure(llm.generate(draftRequest));
    expect(error.message).toContain("outside the requested shape");
    expect(error.usage.inputTokens).toBe(1000);
  });

  it("throws when the answer was cut off", async () => {
    const { llm } = harness([{ status: 200, body: answer(DRAFT_JSON, { choices: [{ index: 0, finish_reason: "length", message: { content: DRAFT_JSON } }] }) }]);
    expect((await failure(llm.generate(draftRequest))).message).toContain("length");
  });

  it("throws on a response that does not match the schema", async () => {
    const { llm } = harness([{ status: 200, body: { choices: [] } }]);
    const error = await failure(llm.generate(draftRequest));
    expect(error.message).toContain("unreadable response");
    expect(error.costUsd).toBe(0);
  });

  it("throws on a response that is not JSON", async () => {
    const { llm } = harness([{ status: 200, body: "<html>" }]);
    expect((await failure(llm.generate(draftRequest))).message).toContain("unreadable response");
  });

  it("throws a non-retryable LlmError on another non-2xx status", async () => {
    const { llm, sent } = harness([{ status: 403, body: { message: "denied" } }]);
    const error = await failure(llm.generate(draftRequest));
    expect(error).toMatchObject({ retryable: false, model: "moonshotai.kimi-k2.5", costUsd: 0, usage: { inputTokens: 0, outputTokens: 0 } });
    expect(error.message).toBe('moonshotai.kimi-k2.5 answered 403: {"message":"denied"}');
    expect(sent).toHaveLength(1);
  });
});

describe("createMantleLlm throttling", () => {
  const throttled = { status: 429, body: { message: "Too many tokens" } };

  it("retries with exponential backoff and jitter, then succeeds", async () => {
    const { llm, sent, waits } = harness([throttled, throttled, ok(DRAFT_JSON)]);
    expect((await llm.generate(draftRequest)).output).toEqual({ sentence: "猫が魚を食べました。" });
    expect(sent).toHaveLength(3);
    expect(waits).toEqual([500 * 0.5, 1000 * 0.5]);
  });

  it("keeps the jitter inside the backoff window", async () => {
    const { llm, waits } = harness([throttled, throttled, ok(DRAFT_JSON)], { random: () => 0.999 });
    await llm.generate(draftRequest);
    expect(waits).toEqual([499.5, 999]);
  });

  it("gives up after the configured attempts with a retryable LlmError", async () => {
    const base = loadMantleConfig({});
    const { llm, sent, waits } = harness([throttled], { config: config({ retry: { ...base.retry, maxAttempts: 3 } }) });
    const error = await failure(llm.review(draftRequest));
    expect(error).toMatchObject({ retryable: true, model: "deepseek.v3.2", costUsd: 0 });
    expect(sent).toHaveLength(3);
    expect(waits).toHaveLength(2);
  });

  it("treats a ThrottlingException body as throttling whatever the status", async () => {
    const { llm, sent } = harness([{ status: 400, body: { error: { type: "ThrottlingException" } } }, ok(DRAFT_JSON)]);
    await llm.generate(draftRequest);
    expect(sent).toHaveLength(2);
  });

  it("signs every attempt again", async () => {
    const dates = [new Date("2026-12-19T10:00:00Z"), new Date("2026-12-19T10:00:01Z")];
    let turn = 0;
    const { llm, sent } = harness([throttled, ok(DRAFT_JSON)], { now: () => dates[Math.min(turn++, 1)] ?? NOW });
    await llm.generate(draftRequest);
    const stamps = sent.map(({ headers }) => Object.entries(headers).find(([name]) => name.toLowerCase() === "x-amz-date")?.[1]);
    expect(stamps).toEqual(["20261219T100000Z", "20261219T100001Z"]);
  });
});

describe("createMantleLlm usage log", () => {
  it("logs one structured line for a successful call", async () => {
    const { llm, lines } = harness([ok(DRAFT_JSON)]);
    await llm.generate(draftRequest);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({
      event: "llm.call",
      outcome: "ok",
      model: "moonshotai.kimi-k2.5",
      role: "generator",
      serviceTier: "default",
      inputTokens: 1000,
      outputTokens: 200,
      costUsd: expect.any(Number),
      latencyMs: expect.any(Number),
    });
    const { latencyMs } = z.looseObject({ latencyMs: z.number() }).parse(JSON.parse(lines[0] ?? ""));
    expect(latencyMs).toBeGreaterThanOrEqual(0);
    expect(latencyMs).toBeLessThan(5000);
  });

  it("logs a call that failed before the endpoint answered with no spend", async () => {
    const { llm, lines } = harness([ok(DRAFT_JSON)]);
    await expect(llm.generate({ ...draftRequest, prompt: " " })).rejects.toThrow();
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({ outcome: "error", inputTokens: 0, outputTokens: 0, costUsd: 0 });
  });

  it("logs one line for a failed call with the spend it caused", async () => {
    const { llm, lines } = harness([ok("{not json}")]);
    await failure(llm.review(draftRequest));
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({ outcome: "error", role: "reviewer", model: "deepseek.v3.2", inputTokens: 1000, outputTokens: 200 });
  });

  it("logs one line, not one per attempt, when throttling gives up", async () => {
    const { llm, lines } = harness([{ status: 429, body: "slow down" }]);
    await failure(llm.generate(draftRequest));
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({ outcome: "error", inputTokens: 0, outputTokens: 0, costUsd: 0 });
  });
});

describe("loadMantleConfig", () => {
  it("defaults to Kimi K2.5 and DeepSeek V3.2 in eu-north-1", () => {
    expect(loadMantleConfig({})).toMatchObject({
      region: "eu-north-1",
      generator: { model: "moonshotai.kimi-k2.5" },
      reviewer: { model: "deepseek.v3.2" },
    });
  });

  it("reads Region, models, tiers and retry from the environment", () => {
    const loaded = loadMantleConfig({
      MANTLE_REGION: "eu-west-2",
      MANTLE_GENERATOR_TIER: "flex",
      MANTLE_REVIEWER_TIER: "default",
      MANTLE_MAX_ATTEMPTS: "7",
      MANTLE_BASE_DELAY_MS: "250",
    });
    expect(loaded).toMatchObject({ region: "eu-west-2", generator: { serviceTier: "flex" }, reviewer: { serviceTier: "default" }, retry: { maxAttempts: 7, baseDelayMs: 250 } });
  });

  it.each([
    { MANTLE_REGION: "" },
    { MANTLE_REGION: "https://evil.example/" },
    { MANTLE_GENERATOR_TIER: "priority" },
    { MANTLE_MAX_ATTEMPTS: "0" },
    { MANTLE_MAX_ATTEMPTS: "1.5" },
    { MANTLE_BASE_DELAY_MS: "-1" },
    { LLM_GENERATOR_MODEL: "unpriced.model" },
    { LLM_REVIEWER_MODEL: "moonshotai.kimi-k2.5" },
  ])("rejects %o", (env) => {
    expect(() => loadMantleConfig(env)).toThrow("invalid Mantle config");
  });
});

describe("createLlmFromEnv", () => {
  it("builds a Mantle provider for LLM_PROVIDER=mantle without touching the network or credentials", () => {
    const llm = createLlmFromEnv({ LLM_PROVIDER: "mantle" });
    expect(typeof llm.generate).toBe("function");
    expect(typeof llm.review).toBe("function");
  });
});

describe("Sha256", () => {
  const hex = async (hash: Sha256) => Buffer.from(await hash.digest()).toString("hex");

  it("hashes what it was fed", async () => {
    const hash = new Sha256();
    hash.update("a");
    hash.update("bc");
    expect(await hex(hash)).toBe(createHash("sha256").update("abc").digest("hex"));
  });

  it("signs as an HMAC when given a secret, and starts over after reset", async () => {
    const hash = new Sha256("key");
    hash.update("discarded");
    hash.reset();
    hash.update("abc");
    expect(await hex(hash)).toBe(createHmac("sha256", "key").update("abc").digest("hex"));
  });
});
