import { describe, expect, it } from "vitest";
import type { Llm } from "@ibbun/llm";
import { writePool, type PointFacts } from "./write-pool.ts";

const facts: PointFacts = { title: "〜ます", formation: ["V-ます"], meaning: "polite", notes: null, sources: ["パンを食べます。"] };
const pool = { form: "V + ます", situation: "someone states a habit", situationTags: ["daily-actions" as const], examples: ["本を読みます。", "海へ行きます。", "水を飲みます。"] };
const answering = (...answers: (typeof pool)[]) => reviewed([], ...answers);
const reviewed = (wrong: string[], ...answers: (typeof pool)[]) => {
  const prompts: string[] = [];
  const llm = {
    generate: async ({ prompt }: { prompt: string }) => {
      prompts.push(prompt);
      return { output: answers[Math.min(prompts.length, answers.length) - 1]!, model: "m", usage: { inputTokens: 1, outputTokens: 1 }, costUsd: 0.5 };
    },
    review: async ({ prompt }: { prompt: string }) => ({
      output: { problems: wrong.filter((example) => prompt.includes(example)).map((example) => ({ example, problem: "unnatural" })) },
      model: "r",
      usage: { inputTokens: 1, outputTokens: 1 },
      costUsd: 0,
    }),
  } as unknown as Llm;
  return { llm, prompts };
};
const clean = async () => [];

describe("writePool", () => {
  it("returns the first answer whose examples all pass, with what it cost", async () => {
    const { llm } = answering(pool);
    expect(await writePool(llm, facts, clean, new Set())).toEqual({ pool, failures: [], costUsd: 0.5 });
  });

  it("asks again with the failures, and gives up after three answers", async () => {
    const { llm, prompts } = answering(pool);
    const result = await writePool(llm, facts, async (example) => (example === "本を読みます。" ? ["「本」 is N1"] : []), new Set());
    expect(result).toEqual({ pool: null, failures: ["本を読みます。: 「本」 is N1"], costUsd: 1.5 });
    expect(prompts).toHaveLength(3);
    expect(prompts[1]).toContain("「本」 is N1");
  });

  it.each([
    ["copies a source Sentence", "パンを食べます。", "copies a Sentence you were shown"],
    ["is used by another Grammar Point", "朝ご飯を作ります。", "another Grammar Point already uses it"],
    ["is used twice in the same pool", "海へ行きます。", "is in the list twice"],
    ["has Latin letters", "Tennisをします。", "Latin letters"],
    ["is longer than 30 characters", `${"あ".repeat(30)}。`, "over 30 characters"],
  ])("refuses an example that %s", async (_, example, why) => {
    const bad = { ...pool, examples: [example, "海へ行きます。", "水を飲みます。"] };
    const { llm, prompts } = answering(bad, pool);
    expect((await writePool(llm, facts, clean, new Set(["朝ご飯を作ります。"]))).pool?.examples).toEqual(["海へ行きます。", "水を飲みます。", "本を読みます。"]);
    expect(prompts[1]).toContain(why);
  });

  it("refuses situation tags that no everyday Place holds together", async () => {
    const { llm, prompts } = answering({ ...pool, situationTags: ["introductions", "plans", "permission", "comparisons"] as never }, pool);
    expect((await writePool(llm, facts, clean, new Set())).pool).toEqual(pool);
    expect(prompts[1]).toContain("no everyday Place has all of the tags");
  });

  it("keeps the examples that passed, and completes the pool from a later answer", async () => {
    const second = { ...pool, examples: ["歌を歌います。", "本を読みます。", "字を書きます。"] };
    const { llm } = answering(pool, second);
    const check = async (example: string) => (example === "本を読みます。" ? ["no"] : []);
    expect((await writePool(llm, facts, check, new Set())).pool?.examples).toEqual(["海へ行きます。", "水を飲みます。", "歌を歌います。", "字を書きます。"]);
  });

  it("drops an example the reviewer refuses, and tells the writer why", async () => {
    const second = { ...pool, examples: ["歌を歌います。", "字を書きます。", "窓を開けます。"] };
    const { llm, prompts } = reviewed(["本を読みます。"], pool, second);
    expect((await writePool(llm, facts, clean, new Set())).pool?.examples).not.toContain("本を読みます。");
    expect(prompts[1]).toContain("本を読みます。: unnatural");
  });

  it("allows an example of exactly 30 characters", async () => {
    const long = `${"あ".repeat(29)}。`;
    const { llm } = answering({ ...pool, examples: [long, "海へ行きます。", "水を飲みます。"] });
    expect((await writePool(llm, facts, clean, new Set())).pool?.examples).toContain(long);
  });

  it("charges nothing for a review when no example passed", async () => {
    const { llm } = answering(pool);
    expect((await writePool(llm, facts, async () => ["no"], new Set())).costUsd).toBe(1.5);
  });

  it("claims its examples, so a later point cannot reuse them", async () => {
    const used = new Set<string>();
    await writePool(answering(pool).llm, facts, clean, used);
    expect([...used]).toEqual(pool.examples);
  });
});
