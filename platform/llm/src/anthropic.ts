import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { costUsd, modelFor, type LlmConfig } from "./config.ts";
import { failedCall, parseJson, parseProviderResponse, parseRequest, shapeAnswer, Tokens, type Llm, type LlmRequest, type LlmRole } from "./llm.ts";

// why: below the SDK's non-streaming timeout, and far above any single draft or review.
const DEFAULT_MAX_TOKENS = 16_000;

export type AnthropicLlmOptions = {
  readonly config: LlmConfig;
  readonly client?: Anthropic;
};

// why: the API sends more fields than ibbun reads; each field it does read is checked.
const MessageAnswer = z.looseObject({
  model: z.string().min(1).max(200),
  stop_reason: z.string().max(100).nullable(),
  content: z.array(z.looseObject({ type: z.string().max(100), text: z.string().optional() })).max(1000),
  usage: z.looseObject({ input_tokens: Tokens, output_tokens: Tokens }),
});

export const createAnthropicLlm = ({ config, client = new Anthropic() }: AnthropicLlmOptions): Llm => {
  const call = async <S extends z.ZodType>(role: LlmRole, request: LlmRequest<S>) => {
    const { system, prompt, output, maxTokens = DEFAULT_MAX_TOKENS } = parseRequest(request);
    const message = await client.messages.create({
      model: modelFor(config, role),
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { format: zodOutputFormat(output) },
    });
    const response = parseProviderResponse("anthropic", MessageAnswer, message);
    const usage = { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
    const spent = { model: response.model, usage, costUsd: costUsd(response.model, usage) };

    if (response.stop_reason !== "end_turn") throw failedCall(spent, `stopped with ${response.stop_reason}`);
    const text = response.content.flatMap((block) => (block.type === "text" && block.text !== undefined ? [block.text] : [])).join("");
    return shapeAnswer(spent, parseJson(text), output);
  };

  return { generate: (request) => call("generator", request), review: (request) => call("reviewer", request) };
};
