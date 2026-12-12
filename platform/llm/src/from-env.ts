import { z } from "zod";
import { createAnthropicLlm } from "./anthropic.ts";
import { createClaudeCodeLlm } from "./claude-code.ts";
import { loadLlmConfig, type LlmConfig } from "./config.ts";
import type { Llm } from "./llm.ts";
import { createOllamaLlm } from "./ollama.ts";

type Env = Readonly<Record<string, string | undefined>>;

const PROVIDERS = {
  anthropic: (config: LlmConfig) => createAnthropicLlm({ config }),
  ollama: (config: LlmConfig, host: string | undefined) => createOllamaLlm({ config, url: host }),
  "claude-code": (config: LlmConfig) => createClaudeCodeLlm({ config }),
} satisfies Record<string, (config: LlmConfig, host: string | undefined) => Llm>;

const ProviderName = z.enum(["anthropic", "ollama", "claude-code"]);

const ProviderEnv = z.strictObject({
  LLM_PROVIDER: z
    .string()
    .max(100)
    .transform((value) => value.split(","))
    .pipe(z.array(ProviderName).min(1).max(2))
    .default(["anthropic"]),
  OLLAMA_HOST: z
    .url({ protocol: /^https?$/, normalize: false })
    .max(2048)
    .optional(),
});

export const createLlmFromEnv = (env: Env): Llm => {
  const config = loadLlmConfig(env);
  const read = ProviderEnv.safeParse(
    Object.fromEntries(["LLM_PROVIDER", "OLLAMA_HOST"].flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]]))),
  );
  if (!read.success) throw new Error(`LLM_PROVIDER must be one or two of ${ProviderName.options.join(", ")}: ${z.prettifyError(read.error)}`);
  const [generator = "anthropic", reviewer = generator] = read.data.LLM_PROVIDER;
  const host = read.data.OLLAMA_HOST;
  const drafts = PROVIDERS[generator](config, host);
  const reviews = PROVIDERS[reviewer](config, host);
  return { generate: (request) => drafts.generate(request), review: (request) => reviews.review(request) };
};
