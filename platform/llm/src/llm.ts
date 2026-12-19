import { z } from "zod";

export type LlmRole = "generator" | "reviewer";

export const MAX_TOKENS = 10_000_000;
export const Tokens = z.number().int().min(0).max(MAX_TOKENS);

export const MAX_PROMPT_LENGTH = 2_000_000;
export const MAX_OUTPUT_TOKENS = 128_000;

const RequestText = z
  .string()
  .min(1)
  .max(MAX_PROMPT_LENGTH)
  .refine((text) => text.trim() !== "", { error: "must not be blank" });

const RequestFields = z.strictObject({
  system: RequestText,
  prompt: RequestText,
  maxTokens: z.number().int().min(1).max(MAX_OUTPUT_TOKENS).optional(),
});

export type LlmRequest<S extends z.ZodType> = {
  readonly system: string;
  readonly prompt: string;
  readonly output: S;
  readonly maxTokens?: number;
};

export type TokenUsage = { readonly inputTokens: number; readonly outputTokens: number };

export type LlmResult<T> = {
  readonly output: T;
  readonly model: string;
  readonly usage: TokenUsage;
  readonly costUsd: number;
};

export interface Llm {
  generate<S extends z.ZodType>(request: LlmRequest<S>): Promise<LlmResult<z.output<S>>>;
  review<S extends z.ZodType>(request: LlmRequest<S>): Promise<LlmResult<z.output<S>>>;
}

export class LlmError extends Error {
  override readonly name = "LlmError";
  readonly model: string;
  readonly usage: TokenUsage;
  readonly costUsd: number;
  readonly retryable: boolean;
  // why: Node runs this file with type stripping only, so no parameter properties.
  constructor(message: string, model: string, usage: TokenUsage, costUsd: number, retryable = false) {
    super(message);
    this.model = model;
    this.usage = usage;
    this.costUsd = costUsd;
    this.retryable = retryable;
  }
}

export type Spent = { readonly model: string; readonly usage: TokenUsage; readonly costUsd: number };

export const NO_USAGE: TokenUsage = { inputTokens: 0, outputTokens: 0 };

export const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const parseRequest = <S extends z.ZodType>({ system, prompt, output, maxTokens }: LlmRequest<S>) => {
  const fields = RequestFields.safeParse({ system, prompt, ...(maxTokens === undefined ? {} : { maxTokens }) });
  if (!fields.success) throw new Error(`invalid LLM request: ${z.prettifyError(fields.error)}`);
  return { system: fields.data.system, prompt: fields.data.prompt, output, maxTokens: fields.data.maxTokens };
};

export const shapeAnswer = <S extends z.ZodType>(spent: Spent, value: unknown, output: S): LlmResult<z.output<S>> => {
  const parsed = output.safeParse(value);
  if (!parsed.success) {
    throw new LlmError(`${spent.model} answered outside the requested shape: ${parsed.error.message}`, spent.model, spent.usage, spent.costUsd);
  }
  return { ...spent, output: parsed.data };
};

export const failedCall = (spent: Spent, why: string): LlmError => new LlmError(`${spent.model} ${why}`, spent.model, spent.usage, spent.costUsd);

export const parseProviderResponse = <S extends z.ZodType>(provider: string, schema: S, value: unknown): z.output<S> => {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new LlmError(`${provider} sent an unreadable response: ${z.prettifyError(parsed.error)}`, provider, NO_USAGE, 0);
  return parsed.data;
};
