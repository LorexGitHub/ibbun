import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createClaudeCodeLlm, createLlmFromEnv, createOllamaLlm, LlmError, loadLlmConfig, runCommand, type LlmRequest, type RunClaude } from "./index.ts";

const config = loadLlmConfig({ LLM_GENERATOR_MODEL: "gemma4:12b" });

const Draft = z.strictObject({ sentence: z.string().min(1) });
const Verdict = z.strictObject({ approved: z.boolean() });
const draftRequest: LlmRequest<typeof Draft> = { system: "Write one N5 Sentence.", prompt: "Use 猫.", output: Draft };
const reviewRequest: LlmRequest<typeof Verdict> = { system: "Judge the draft.", prompt: "猫が魚を食べました。", output: Verdict };

const ChatBodySchema = z.strictObject({
  model: z.string(),
  stream: z.boolean(),
  format: z.unknown(),
  messages: z.array(z.strictObject({ role: z.string(), content: z.string() })),
  options: z.strictObject({ num_predict: z.number() }),
});
const read = <S extends z.ZodType>(schema: S, value: unknown): z.output<S> => {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  return parsed.data;
};
type ChatBody = z.infer<typeof ChatBodySchema>;

const ollama = (respond: (body: ChatBody) => object) => {
  const seen: ChatBody[] = [];
  const fetch = async (_url: string | URL | Request, init: RequestInit = {}) => {
    const body: ChatBody = read(ChatBodySchema, JSON.parse(String(init.body)));
    seen.push(body);
    return Response.json({ model: body.model, done_reason: "stop", prompt_eval_count: 80, eval_count: 12, ...respond(body) });
  };
  return { llm: createOllamaLlm({ config, fetch: fetch as typeof globalThis.fetch }), seen };
};
const says = (value: unknown) => ({ message: { role: "assistant", content: JSON.stringify(value) } });

describe("Ollama llm, replaying /api/chat answers", () => {
  it("sends the system prompt, the prompt and the JSON Schema as format, and parses the answer", async () => {
    const { llm, seen } = ollama(() => says({ sentence: "猫です。" }));
    const result = await llm.generate({ ...draftRequest, maxTokens: 300 });
    expect(result).toEqual({ output: { sentence: "猫です。" }, model: "gemma4:12b", usage: { inputTokens: 80, outputTokens: 12 }, costUsd: 0 });
    expect(seen[0]).toMatchObject({
      model: "gemma4:12b",
      stream: false,
      options: { num_predict: 300 },
      messages: [
        { role: "system", content: draftRequest.system },
        { role: "user", content: draftRequest.prompt },
      ],
      format: { type: "object", properties: { sentence: { type: "string" } }, required: ["sentence"] },
    });
  });

  it("rejects an answer cut off at the token limit, reporting its tokens", async () => {
    const { llm } = ollama(() => ({ ...says({ sentence: "猫" }), done_reason: "length" }));
    const error = (await llm.generate(draftRequest).catch((e: unknown) => e)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect([error.message, error.usage]).toEqual(["gemma4:12b stopped with length", { inputTokens: 80, outputTokens: 12 }]);
  });

  it("counts no tokens when the answer reports none", async () => {
    const { llm } = ollama(() => ({ ...says({ approved: true }), prompt_eval_count: undefined, eval_count: undefined }));
    expect((await llm.review(reviewRequest)).usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  it("rejects a response that is not a chat answer, at no cost", async () => {
    const { llm } = ollama(() => ({ message: 5 }));
    const error = (await llm.generate(draftRequest).catch((e: unknown) => e)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect([error.usage, error.costUsd]).toEqual([{ inputTokens: 0, outputTokens: 0 }, 0]);
  });

  it("rejects an answer outside the requested shape", async () => {
    const { llm } = ollama(() => says({ sentence: "" }));
    await expect(llm.generate(draftRequest)).rejects.toThrow("gemma4:12b answered outside the requested shape");
  });

  it("rejects an HTTP error", async () => {
    const fetch = async () => new Response("model not found", { status: 404 });
    const llm = createOllamaLlm({ config, fetch: fetch as typeof globalThis.fetch });
    await expect(llm.generate(draftRequest)).rejects.toThrow("ollama answered 404: model not found");
  });

  it("sends one request at a time, so a call waiting its turn never sits in Ollama's queue past fetch's headers timeout", async () => {
    let inFlight = 0;
    let most = 0;
    const fetch = async () => {
      most = Math.max(most, ++inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight--;
      return Response.json({ model: "gemma4:12b", done_reason: "stop", ...says({ sentence: "猫です。" }) });
    };
    const llm = createOllamaLlm({ config, fetch: fetch as typeof globalThis.fetch });
    await Promise.all([llm.generate(draftRequest), llm.generate(draftRequest), llm.generate(draftRequest)]);
    expect(most).toBe(1);
  });

  it("keeps going after a failed call", async () => {
    let calls = 0;
    const fetch = async () => (++calls === 1 ? new Response("boom", { status: 500 }) : Response.json({ model: "gemma4:12b", done_reason: "stop", ...says({ sentence: "猫です。" }) }));
    const llm = createOllamaLlm({ config, fetch: fetch as typeof globalThis.fetch });
    const [first, second] = await Promise.allSettled([llm.generate(draftRequest), llm.generate(draftRequest)]);
    expect(first.status).toBe("rejected");
    expect(second).toMatchObject({ status: "fulfilled", value: { output: { sentence: "猫です。" } } });
  });
});

const claudeCode = (respond: (args: readonly string[]) => object) => {
  const seen: { args: readonly string[]; stdin: string }[] = [];
  const run: RunClaude = async (args, stdin) => {
    seen.push({ args, stdin });
    return JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      modelUsage: {
        "claude-haiku-4-5-20251001": { inputTokens: 900, outputTokens: 13, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 },
        "claude-opus-5-5": { inputTokens: 2, outputTokens: 90, cacheReadInputTokens: 100, cacheCreationInputTokens: 5585 },
      },
      ...respond(args),
    });
  };
  return { llm: createClaudeCodeLlm({ config, run }), seen };
};

describe("Claude Code llm, replaying claude -p answers", () => {
  it("runs the reviewer model without tools, the prompt on stdin and the JSON Schema as an argument", async () => {
    const { llm, seen } = claudeCode(() => ({ structured_output: { approved: true } }));
    const result = await llm.review(reviewRequest);
    expect(result).toEqual({ output: { approved: true }, model: "claude-opus-5-5", usage: { inputTokens: 5687, outputTokens: 90 }, costUsd: 0 });
    const { args, stdin } = seen[0]!;
    expect(stdin).toBe(reviewRequest.prompt);
    const flag = (name: string) => args[args.indexOf(name) + 1];
    expect([args[0], flag("--model"), flag("--system-prompt"), flag("--tools"), flag("--output-format")]).toEqual([
      "-p",
      "claude-opus-5-5",
      reviewRequest.system,
      "",
      "json",
    ]);
    const schema = read(z.record(z.string(), z.unknown()), JSON.parse(flag("--json-schema") ?? ""));
    expect(schema).toMatchObject({ type: "object", properties: { approved: { type: "boolean" } } });
    expect(schema).not.toHaveProperty("$schema");
  });

  it("rejects a run that ended in error, reporting its tokens", async () => {
    const { llm } = claudeCode(() => ({ subtype: "error_max_turns", is_error: true }));
    const error = (await llm.review(reviewRequest).catch((e: unknown) => e)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect([error.message, error.usage, error.costUsd]).toEqual(["claude-opus-5-5 stopped with error_max_turns", { inputTokens: 5687, outputTokens: 90 }, 0]);
  });

  it("rejects a run flagged as an error, quoting its result", async () => {
    const { llm } = claudeCode(() => ({ is_error: true, result: "rate limited" }));
    await expect(llm.review(reviewRequest)).rejects.toThrow("claude-opus-5-5 stopped with success: rate limited");
  });

  it("counts no tokens when the run reports no usage for the model", async () => {
    const { llm } = claudeCode(() => ({ modelUsage: undefined, structured_output: { approved: true } }));
    expect((await llm.review(reviewRequest)).usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  it("rejects a structured output outside the requested shape", async () => {
    const { llm } = claudeCode(() => ({ structured_output: { approved: "yes" } }));
    await expect(llm.review(reviewRequest)).rejects.toThrow("claude-opus-5-5 answered outside the requested shape");
  });
});

describe("runCommand", () => {
  const node = runCommand(process.execPath);

  it("passes stdin and resolves to stdout, however long", async () => {
    const echo = "process.stdin.pipe(process.stdout)";
    const text = "猫".repeat(1000);
    await expect(node(["-e", echo], text)).resolves.toBe(text);
  });

  it("rejects with the command's stderr", async () => {
    const fail = "process.stderr.write('no session'); process.exit(1)";
    await expect(node(["-e", fail], "")).rejects.toThrow(new Error(`${process.execPath} failed: no session`));
  });
});

describe("createLlmFromEnv", () => {
  const base = { LLM_GENERATOR_MODEL: "gemma4:12b" };

  it("takes one provider per role from LLM_PROVIDER", () => {
    expect(() => createLlmFromEnv({ ...base, LLM_PROVIDER: "ollama,claude-code" })).not.toThrow();
    expect(() => createLlmFromEnv({ ...base, LLM_PROVIDER: "ollama" })).not.toThrow();
  });

  it("refuses an unknown provider, or more than two", () => {
    const message = "LLM_PROVIDER must be one or two of anthropic, ollama, claude-code";
    expect(() => createLlmFromEnv({ ...base, LLM_PROVIDER: "openai" })).toThrow(message);
    expect(() => createLlmFromEnv({ ...base, LLM_PROVIDER: "ollama,ollama,ollama" })).toThrow(message);
  });

  it("still refuses one model for both roles", () => {
    expect(() => createLlmFromEnv({ LLM_PROVIDER: "ollama", LLM_GENERATOR_MODEL: "gemma4:12b", LLM_REVIEWER_MODEL: "gemma4:12b" })).toThrow(
      "generator and reviewer must be different models",
    );
  });
});
