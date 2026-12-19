import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createMantleLlm, loadMantleConfig } from "./index.ts";

const Answer = z.strictObject({ sentence: z.string().min(1) });
const request = { system: "Reply with JSON only.", prompt: 'Write one short N5 Japanese sentence about a cat as {"sentence": "..."}.', output: Answer, maxTokens: 300 };

describe.skipIf(process.env["MANTLE_LIVE"] !== "1")("Mantle live smoke", () => {
  it.each(["default", "flex"] as const)("generates and reviews on the %s tier", async (tier) => {
    const base = loadMantleConfig(process.env);
    const llm = createMantleLlm({ config: { ...base, generator: { ...base.generator, serviceTier: tier }, reviewer: { ...base.reviewer, serviceTier: tier } } });
    const draft = await llm.generate(request);
    const verdict = await llm.review(request);
    expect(draft.output.sentence.length).toBeGreaterThan(0);
    expect(verdict.usage.outputTokens).toBeGreaterThan(0);
  }, 120_000);
});
