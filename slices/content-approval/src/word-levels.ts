import type { Authoring, CheckedSentence, Failure, QueueEntry } from "@ibbun/content-graph/authoring";
import type { Llm } from "@ibbun/llm";
import { z } from "zod";
import { fill, rubricFor } from "./rubrics.ts";

/** A Word a text uses above its level. */
export type OutOfReachWord = { id: string; surface: string; level: string };

/** The Words whose level the reviewer doubts, each with its note, and who said so. */
export type WrongLevels = { words: (OutOfReachWord & { note: string })[]; rubricVersion: string; model: string };

/** The reviewer's answer: for each Word, whether its JLPT Level looks wrong. */
export const WordLevelAnswer = z.object({
  words: z.array(z.object({ surface: z.string(), levelLooksWrong: z.boolean(), note: z.string() })),
  confidence: z.number(),
});

const OUT_OF_REACH = "out-of-reach";
const SURFACE = /^「(.+?)」 is /u;

/**
 * The Words behind the failures, when being out of reach is the only way the text failed and every one is a Word.
 * Anything else (a missing batch item, a Grammar Point out of reach, a bad length) is the generator's to fix.
 */
export const outOfReachWords = (sentences: readonly CheckedSentence[], failures: readonly Failure[]): OutOfReachWord[] | null => {
  if (!failures.length || failures.some((f) => f.check !== OUT_OF_REACH)) return null;
  const known = new Map(sentences.flatMap((s) => s.tokens.flatMap((t) => (t.word ? [[t.surface, { id: t.word.id, surface: t.surface, level: t.word.level ?? "Unlevelled" }] as const] : []))));
  const found = failures.map((f) => known.get(SURFACE.exec(f.message)?.[1] ?? ""));
  return found.every((w) => w !== undefined) ? [...new Map(found.map((w) => [w!.id, w!])).values()] : null;
};

/**
 * Asks the reviewer whether the Words' levels look wrong. Returns the Words with the reviewer's notes only when it is
 * confident and says so of every one: a text with one Word that is just too hard is still the generator's to fix.
 */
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

/** Puts each doubted Word in front of the supervisor, who settles it with an Editorial Level Candidate. */
export const escalateWords = (a: Authoring, textId: string, level: string, found: WrongLevels): Promise<QueueEntry[]> =>
  Promise.all(found.words.map((w) => a.enqueue({ reason: "escalated", recordId: w.id, detail: { from: OUT_OF_REACH, level: w.level, textLevel: level, textId, reason: w.note } })));
