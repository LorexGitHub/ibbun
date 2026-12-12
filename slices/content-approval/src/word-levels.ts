import type { Authoring, CheckedSentence, Failure, QueueEntry } from "@ibbun/content-graph/authoring";
import { LlmError, type Llm } from "@ibbun/llm";
import { z } from "zod";
import { fill, rubricFor } from "./rubrics.ts";

export type OutOfReachWord = { id: string; surface: string; level: string };

export type WrongLevels = { words: (OutOfReachWord & { note: string })[]; rubricVersion: string; model: string };

export const WordLevelAnswer = z.strictObject({
  words: z.array(z.strictObject({ surface: z.string().min(1).max(100), levelLooksWrong: z.boolean(), note: z.string().max(2000) })).max(100),
  confidence: z.number().min(0).max(1),
});

const OUT_OF_REACH = "out-of-reach";
const SURFACE = /^「(.+?)」 is /u;

export const outOfReachWords = (sentences: readonly CheckedSentence[], failures: readonly Failure[]): OutOfReachWord[] | null => {
  if (!failures.length || failures.some((f) => f.check !== OUT_OF_REACH)) return null;
  const known = new Map(sentences.flatMap((s) => s.tokens.flatMap((t) => (t.word ? [[t.surface, { id: t.word.id, surface: t.surface, level: t.word.level ?? "Unlevelled" }] as const] : []))));
  const found = failures.map((f) => known.get(SURFACE.exec(f.message)?.[1] ?? ""));
  return found.every((w) => w !== undefined) ? [...new Map(found.map((w) => [w!.id, w!])).values()] : null;
};

export const wordsWithWrongLevel = async (llm: Llm, minConfidence: number, level: string, words: readonly OutOfReachWord[], sentences: readonly CheckedSentence[]): Promise<WrongLevels | null> => {
  const rubric = rubricFor("word-level");
  const result = await llm.review({
    system: `Judge the Words' levels. Rubric ${rubric.version}.`,
    prompt: fill(rubric.template, {
      level,
      words: words.map((w) => `- ${w.surface}: ${w.level}`).join("\n"),
      sentences: sentences.map((s) => s.text).join("\n"),
    }),
    output: WordLevelAnswer,
  });
  const notes = new Map(result.output.words.filter((w) => w.levelLooksWrong).map((w) => [w.surface, w.note]));
  if (result.output.confidence < minConfidence || !words.every((w) => notes.has(w.surface))) return null;
  return { words: words.map((w) => ({ ...w, note: notes.get(w.surface)! })), rubricVersion: rubric.version, model: result.model };
};

export const escalateWords = (a: Authoring, textId: string, level: string, found: WrongLevels): Promise<QueueEntry[]> =>
  Promise.all(found.words.map((w) => a.enqueue({ reason: "escalated", recordId: w.id, detail: { from: OUT_OF_REACH, level: w.level, textLevel: level, textId, reason: w.note } })));
