import { execFile } from "node:child_process";
import { z } from "zod";
import { modelFor, type LlmConfig } from "./config.ts";
import { failedCall, parseJson, parseProviderResponse, parseRequest, shapeAnswer, Tokens, type Llm, type LlmRequest, type LlmRole } from "./llm.ts";

export type RunClaude = (args: readonly string[], stdin: string) => Promise<string>;

export type ClaudeCodeLlmOptions = {
  readonly config: LlmConfig;
  readonly run?: RunClaude;
};

// why: the CLI sends more fields than ibbun reads; each field it does read is checked.
const ClaudeResult = z.looseObject({
  is_error: z.boolean(),
  subtype: z.string().min(1).max(200),
  result: z.string().max(100_000).optional(),
  structured_output: z.unknown().optional(),
  modelUsage: z.record(z.string().max(200), z.unknown()).optional(),
});

const ModelUsage = z.looseObject({ inputTokens: Tokens, outputTokens: Tokens, cacheReadInputTokens: Tokens, cacheCreationInputTokens: Tokens });

export const runCommand =
  (command: string): RunClaude =>
  (args, stdin) =>
    new Promise((resolve, reject) => {
      const child = execFile(command, [...args], { maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) =>
        error ? reject(new Error(`${command} failed: ${stderr || error.message}`)) : resolve(stdout),
      );
      child.stdin?.end(stdin);
    });

export const createClaudeCodeLlm = ({ config, run = runCommand("claude") }: ClaudeCodeLlmOptions): Llm => {
  const call = async <S extends z.ZodType>(role: LlmRole, request: LlmRequest<S>) => {
    const { system, prompt, output } = parseRequest(request);
    const model = modelFor(config, role);
    const args = ["-p", "--model", model, "--system-prompt", system, "--tools", "", "--no-session-persistence"];
    // why: the CLI's validator does not know zod's draft 2020-12 meta-schema.
    const { $schema: _, ...schema } = z.toJSONSchema(output);
    const stdout = await run([...args, "--output-format", "json", "--json-schema", JSON.stringify(schema)], prompt);
    const answer = parseProviderResponse("claude", ClaudeResult, parseJson(stdout));
    const reported = answer.modelUsage?.[model];
    // why: the CLI leaves a model out of modelUsage when it used none of its tokens.
    const used = reported === undefined ? undefined : parseProviderResponse("claude", ModelUsage, reported);
    const usage = {
      inputTokens: used ? used.inputTokens + used.cacheReadInputTokens + used.cacheCreationInputTokens : 0,
      outputTokens: used ? used.outputTokens : 0,
    };
    const spent = { model, usage, costUsd: 0 };

    if (answer.is_error || answer.subtype !== "success") throw failedCall(spent, `stopped with ${[answer.subtype, answer.result].filter(Boolean).join(": ")}`);
    return shapeAnswer(spent, answer.structured_output, output);
  };

  return { generate: (request) => call("generator", request), review: (request) => call("reviewer", request) };
};
