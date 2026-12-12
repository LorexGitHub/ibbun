import { z } from "zod";
import { costUsd, modelFor, type LlmConfig } from "./config.ts";
import { failedCall, parseJson, parseProviderResponse, parseRequest, shapeAnswer, Tokens, type Llm, type LlmRequest, type LlmRole } from "./llm.ts";

const DEFAULT_MAX_TOKENS = 16_000;
const DEFAULT_URL = "http://localhost:11434";
const MAX_ERROR_BODY = 500;

export type OllamaLlmOptions = {
  readonly config: LlmConfig;
  readonly url?: string;
  readonly fetch?: typeof globalThis.fetch;
};

// why: Ollama sends more fields than ibbun reads; each field it does read is checked.
const ChatAnswer = z.looseObject({
  model: z.string().min(1).max(200),
  message: z.looseObject({ content: z.string().max(10_000_000) }),
  done_reason: z.string().max(100).optional(),
  prompt_eval_count: Tokens.optional(),
  eval_count: Tokens.optional(),
});

export const createOllamaLlm = ({ config, url = DEFAULT_URL, fetch = globalThis.fetch }: OllamaLlmOptions): Llm => {
  const call = async <S extends z.ZodType>(role: LlmRole, request: LlmRequest<S>) => {
    const { system, prompt, output, maxTokens = DEFAULT_MAX_TOKENS } = parseRequest(request);
    const model = modelFor(config, role);
    const response = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: z.toJSONSchema(output),
        options: { num_predict: maxTokens },
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!response.ok) throw new Error(`ollama answered ${response.status}: ${(await response.text()).slice(0, MAX_ERROR_BODY)}`);
    const body: unknown = await response.json();
    const answer = parseProviderResponse("ollama", ChatAnswer, body);
    // why: Ollama leaves the counts out when it reuses a cached prompt or stops before sampling.
    const { prompt_eval_count: inputTokens = 0, eval_count: outputTokens = 0 } = answer;
    const usage = { inputTokens, outputTokens };
    const spent = { model, usage, costUsd: costUsd(model, usage) };

    if (answer.done_reason !== "stop") throw failedCall(spent, `stopped with ${answer.done_reason}`);
    return shapeAnswer(spent, parseJson(answer.message.content), output);
  };

  // why: Ollama answers one request at a time and sends no headers until a request's turn starts, so concurrent jobs would wait in its queue past fetch's 300 s headers timeout. They wait here instead.
  let turn: Promise<unknown> = Promise.resolve();
  const oneAtATime = <T>(run: () => Promise<T>): Promise<T> => {
    const result = turn.then(run);
    turn = result.catch(() => undefined);
    return result;
  };

  return {
    generate: (request) => oneAtATime(() => call("generator", request)),
    review: (request) => oneAtATime(() => call("reviewer", request)),
  };
};
