import { z } from "zod";
import type { Llm } from "@ibbun/llm";
import { PARTS, PointPool, SITUATION_TAGS } from "../../kinds/batch-text/prompt/index.ts";

const ATTEMPTS = 3;
const EXAMPLES_MIN = 3;
const EXAMPLES_MAX = 5;
const EXAMPLE_MAX = 30;

export type PointFacts = { title: string; formation: readonly string[]; meaning: string; notes: string | null; sources: readonly string[] };
export type CheckExample = (example: string) => Promise<readonly string[]>;
export type Written = { pool: PointPool | null; failures: string[]; costUsd: number };

const PLACES = PARTS.worlds.filter((world) => world.id === "everyday").flatMap((world) => world.places);

const SYSTEM = [
  "You are a Japanese teacher preparing material for a writer of graded readers.",
  "Learners copy what they read, so every sentence must be natural, correct Japanese.",
  'Answer with JSON only, in exactly this shape: {"form": "…", "situation": "…", "situationTags": ["…"], "examples": ["…", "…", "…", "…"]}.',
].join(" ");

const promptFor = (point: PointFacts, level: string, failures: readonly string[]): string =>
  [
    `Describe this JLPT ${level} Grammar Point for the writer.`,
    `Grammar Point: ${point.title}`,
    `Formation: ${point.formation.join(" / ")}`,
    `Meaning: ${point.meaning}`,
    ...(point.notes ? [`Notes: ${point.notes}`] : []),
    "Sentences that already use it (do not copy them):",
    ...point.sources.map((source) => `- ${source}`),
    "",
    "Give:",
    '- "form": the pattern in a few symbols, like "V-て + もいいですか (asking permission)".',
    '- "situation": one English sentence saying who says it and when, so that using it is natural.',
    `- "situationTags": one or two of ${SITUATION_TAGS.join(", ")}. Two tags must both belong to one of these places:`,
    ...PLACES.map((place) => `  - ${place.tags.join(", ")}`),
    `- "examples": 4 new sentences of different content, each at most ${EXAMPLE_MAX} characters, ending in 。 or ？. Use the Grammar Point in the same spelling and form as the sentences above, and only JLPT ${level} words apart from it. Write a word in kanji only where a ${level} learner would know it.`,
    ...(failures.length ? ["", "Your last answer was refused. Fix these:", ...failures.map((failure) => `- ${failure}`)] : []),
  ].join("\n");

const tagFailures = (pool: PointPool): string[] =>
  PLACES.some((place) => pool.situationTags.every((tag) => place.tags.includes(tag)))
    ? []
    : [`no everyday Place has all of the tags ${pool.situationTags.join(", ")}`];

const reasonsAgainst = async (example: string, point: PointFacts, check: CheckExample, used: ReadonlySet<string>): Promise<string[]> => [
  ...(point.sources.includes(example) ? ["copies a Sentence you were shown"] : []),
  ...(used.has(example) ? ["another Grammar Point already uses it"] : []),
  ...([...example].length > EXAMPLE_MAX ? [`is over ${EXAMPLE_MAX} characters`] : []),
  ...(/[A-Za-zＡ-Ｚａ-ｚ]/.test(example) ? ["has Latin letters"] : []),
  ...(await check(example)),
];

const judge = async (examples: readonly string[], point: PointFacts, check: CheckExample, used: ReadonlySet<string>) => {
  const judged = await Promise.all(examples.map(async (example) => ({ example, reasons: await reasonsAgainst(example, point, check, used) })));
  return {
    passed: judged.filter((j) => !j.reasons.length).map((j) => j.example),
    failures: [
      ...judged.flatMap((j) => j.reasons.map((reason) => `${j.example}: ${reason}`)),
      ...examples.filter((example, i) => examples.indexOf(example) !== i).map((example) => `${example}: is in the list twice`),
    ],
  };
};

const Review = z.strictObject({ problems: z.array(z.strictObject({ example: z.string().min(1).max(200), problem: z.string().min(1).max(600) })).max(20) });

const REVIEWER = [
  "You proofread example sentences for learners of Japanese, who will copy them.",
  "List every sentence that a native speaker would not say as written: wrong grammar, a wrong particle, a missing counter, nonsense, stilted wording, or a misuse of the Grammar Point. Never list a sentence that is acceptable; if all are, answer with an empty list.",
  'Answer with JSON only, in exactly this shape: {"problems": [{"example": "<the sentence exactly as given>", "problem": "<short reason in English>"}]}.',
].join(" ");

const review = async (llm: Llm, point: PointFacts, examples: readonly string[]) => {
  if (!examples.length) return { problems: [], costUsd: 0 };
  const prompt = [`Grammar Point: ${point.title}`, `Meaning: ${point.meaning}`, "Sentences:", ...examples.map((example) => `- ${example}`)].join("\n");
  const answer = await llm.review({ system: REVIEWER, prompt, output: Review });
  return { problems: answer.output.problems, costUsd: answer.costUsd };
};

export const writePool = async (llm: Llm, point: PointFacts, check: CheckExample, used: Set<string>, level = "N5"): Promise<Written> => {
  let failures: string[] = [];
  let passed: string[] = [];
  let costUsd = 0;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const answer = await llm.generate({ system: SYSTEM, prompt: promptFor(point, level, failures), output: PointPool });
    costUsd += answer.costUsd;
    const judged = await judge(answer.output.examples, point, check, used);
    const reviewed = await review(llm, point, judged.passed);
    costUsd += reviewed.costUsd;
    const refused = new Set(reviewed.problems.map((p) => p.example));
    const wrongTags = tagFailures(answer.output);
    failures = [...wrongTags, ...judged.failures, ...reviewed.problems.map((p) => `${p.example}: ${p.problem}`)];
    // why: other points are written at the same time, so an example can be taken while this one was being checked
    passed = [...new Set([...passed, ...judged.passed])].filter((example) => !used.has(example) && !refused.has(example));
    if (passed.length >= EXAMPLES_MIN && !wrongTags.length) {
      const examples = passed.slice(0, EXAMPLES_MAX);
      for (const example of examples) used.add(example);
      return { pool: { ...answer.output, examples }, failures: [], costUsd };
    }
  }
  return { pool: null, failures, costUsd };
};
