import type { z } from "zod";
import { costUsd, modelFor, type LlmConfig } from "./config.ts";
import { parseJson, parseRequest, shapeAnswer, type Llm, type LlmRequest, type LlmRole } from "./llm.ts";

export type FakeLlmCall = { readonly role: LlmRole; readonly system: string; readonly prompt: string };

export interface FakeLlm extends Llm {
  calls(): FakeLlmCall[];
}

export const createFakeLlm = ({
  config,
  answer,
}: {
  config: LlmConfig;
  answer: (call: FakeLlmCall) => unknown;
}): FakeLlm => {
  const seen: FakeLlmCall[] = [];

  const call = async <S extends z.ZodType>(role: LlmRole, request: LlmRequest<S>) => {
    const { system, prompt, output } = parseRequest(request);
    const received = { role, system, prompt };
    seen.push(received);
    // why: a real model answers with JSON text, so the fake's answer takes the same trip.
    const text = JSON.stringify(answer(received)) ?? "";
    const model = modelFor(config, role);
    const usage = { inputTokens: system.length + prompt.length, outputTokens: text.length };
    return shapeAnswer({ model, usage, costUsd: costUsd(model, usage) }, parseJson(text), output);
  };

  return {
    generate: (request) => call("generator", request),
    review: (request) => call("reviewer", request),
    calls: () => [...seen],
  };
};
