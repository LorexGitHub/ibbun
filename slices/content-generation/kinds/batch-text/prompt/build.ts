import { z } from "zod";
import type { JlptLevel } from "@ibbun/shared";
import { text } from "../../../parse.ts";
import { MISTAKE_RULES } from "./mistakes.ts";
import { pickOne, type Rng } from "./rng.ts";
import type { Point } from "./points.ts";
import type { Genre, Setting } from "./scenes.ts";

export const BatchTextOutput = z.strictObject({ title: text(200), text: text(4000) });
export type BatchTextOutput = z.infer<typeof BatchTextOutput>;

export type Feedback = { kind: "checks"; failures: readonly string[] } | { kind: "review"; problems: readonly string[] };

export type BuiltPrompt = { system: string; prompt: string };

export type PromptInput = {
  points: readonly Point[];
  earlier: readonly string[];
  genre: Genre;
  setting: Setting;
  level: JlptLevel | null;
  length: { target: number; min: number; max: number };
  rng: Rng;
};

const SYSTEM = [
  "You are a teacher who writes graded readers for learners of Japanese.",
  "Learners copy what they read, so every sentence must be natural, correct Japanese that you would be happy to see them reuse.",
  "Spell every word the way Japanese newspapers do, with kanji wherever they use it (三時から, not さんじから): the app shows the readings, and an automatic check cannot split a text written in kana.",
  'Answer with JSON only, in exactly this shape: {"title": "<a short Japanese title>", "text": "<the whole text>"}.',
].join(" ");

const levelRule = (level: JlptLevel | null) =>
  level ? `Use only words and grammar at JLPT ${level} or easier, apart from the Grammar Points below.` : "Use only common words and grammar, apart from the Grammar Points below.";

const bullets = (items: readonly string[]) => items.map((item) => `- ${item}`);

const pointBlock = (point: Point, rng: Rng) => [
  `Grammar Point: ${point.form}`,
  `  Situation it needs: ${point.situation}`,
  `  Example of the form: ${pickOne(point.examples, rng)}`,
];

export const buildPrompt = ({ points, earlier, genre, setting, level, length, rng }: PromptInput): BuiltPrompt => {
  const lines = [
    `Write ${genre.instruction}, about ${length.target} characters long and never under ${length.min} or over ${length.max}. ${levelRule(level)}`,
    `It happens in ${setting.description}.`,
    "Two named characters, with Japanese names, go through one afternoon or evening. Tell it in time order.",
    "The plot: a character wants something, a problem gets in the way, and the two find a solution. The problem is what causes any request or rule in the text.",
    "",
    `Use every one of these ${points.length} Grammar Points at least once, in a situation where it is natural. The examples show the form only; do not copy them.`,
    ...points.flatMap((point) => pointBlock(point, rng)),
    ...(earlier.length ? ["", "Where it fits, also bring back these items the learner has met before:", ...bullets(earlier)] : []),
    "",
    "Avoid these kinds of mistakes:",
    ...bullets(MISTAKE_RULES),
  ];
  return { system: SYSTEM, prompt: lines.join("\n") };
};

const feedbackLines = (feedback: Feedback): string[] =>
  feedback.kind === "checks"
    ? ["The automatic checks failed:", ...bullets(feedback.failures)]
    : ["A reviewer found these problems:", ...bullets(feedback.problems)];

export const buildFixPrompt = (draft: BatchTextOutput, feedback: Feedback, { points, level, length }: Pick<PromptInput, "points" | "level" | "length">): BuiltPrompt => {
  const lines = [
    "Here is the text you wrote, as JSON:",
    JSON.stringify(draft),
    "",
    ...feedbackLines(feedback),
    "",
    "Rewrite the text to fix this. Keep the story and both characters; change only what the problems need.",
    `Keep it between ${length.min} and ${length.max} characters long. ${levelRule(level)}`,
    "The rewritten text must use every one of these Grammar Points, also the ones the problems do not name:",
    ...bullets(points.map((point) => point.form)),
    "Answer with JSON only, in the same shape.",
  ];
  return { system: SYSTEM, prompt: lines.join("\n") };
};
