import type { Authoring, CheckedSentence, Failure, MatcherRule, Row, TextItem } from "@ibbun/content-graph/authoring";
import type { Nlp } from "@ibbun/nlp";
import { z } from "zod";
import { checkedSentence, toStoredTokens } from "./checks.ts";
import type { Rec } from "./drafts.ts";

export type PassageLine = { link: Row<"passageContainsSentence">; sentence: Row<"sentence"> };

export type PassageUnit = {
  primary: Rec;
  records: Rec[];
  passage: Row<"readingPassage">;
  lines: PassageLine[];
};

export const passageUnit = async (a: Authoring, passageId: string): Promise<PassageUnit | undefined> => {
  const [passage] = await a.rows("readingPassage", { id: passageId, approval: "draft", retired: false });
  if (!passage) return undefined;
  const links = (await a.rows("passageContainsSentence", { passageId, retired: false })).sort((x, y) => x.position - y.position);
  const lines = await Promise.all(links.map(async (link) => ({ link, sentence: (await a.rows("sentence", { id: link.sentenceId }))[0]! })));
  const records: Rec[] = [
    ...lines.map(({ sentence }) => ({ table: "sentence" as const, id: sentence.id })),
    ...lines.map(({ link }) => ({ table: "passageContainsSentence" as const, id: link.id })),
    { table: "readingPassage", id: passage.id },
  ];
  return { primary: { table: "readingPassage", id: passage.id }, records, passage, lines };
};

export const requestOfRun = async (a: Authoring, runId: string) => {
  const [run] = await a.rows("generationRun", { id: runId });
  return (await a.rows("generationRequest", { id: run!.requestId }))[0]!;
};

export const tokenise = async (a: Authoring, nlp: Nlp, lines: readonly PassageLine[], versions?: Map<string, number>): Promise<CheckedSentence[]> => {
  const checked: CheckedSentence[] = [];
  for (const { sentence } of lines) {
    const tokens = toStoredTokens(await nlp.tokenize(sentence.text));
    const version = versions ? versions.get(sentence.id)! : await a.version(sentence.id);
    await a.update("sentence", { id: sentence.id }, { tokens }, version);
    if (versions) versions.set(sentence.id, version + 1);
    checked.push(await checkedSentence(a, sentence, tokens));
  }
  return checked;
};

const pointItem = async (a: Authoring, id: string): Promise<TextItem | undefined> => {
  const [point] = await a.rows("grammarPoint", { studyItemId: id });
  return point?.matcherRule ? { type: "grammar_point", id, rule: point.matcherRule as MatcherRule, title: point.title } : undefined;
};

const itemOf = async (a: Authoring, id: string): Promise<TextItem | undefined> => {
  const [item] = await a.rows("studyItem", { id });
  return item?.type === "grammar_point" ? pointItem(a, id) : undefined;
};

export const textItems = async (a: Authoring, ids: readonly string[]): Promise<TextItem[]> =>
  (await Promise.all(ids.map((id) => itemOf(a, id)))).filter((item): item is TextItem => item !== undefined);

export const unruledPoints = async (a: Authoring, ids: readonly string[]): Promise<{ id: string; title: string }[]> =>
  (await Promise.all(ids.map((studyItemId) => a.rows("grammarPoint", { studyItemId }))))
    .flat()
    .filter((point) => !point.matcherRule)
    .map((point) => ({ id: point.studyItemId, title: point.title }));

export const itemLabel = (item: TextItem): string => `Grammar Point ${item.title || item.id}`;

export const TextPlan = z.strictObject({
  givenIds: z.array(z.string().min(1).max(100)).max(500),
  length: z.strictObject({ min: z.number().int().nonnegative().max(100_000), max: z.number().int().nonnegative().max(100_000) }),
});

export const contextOf = <S extends z.ZodType>(prefix: string, schema: S, reason: string): z.output<S> | null => {
  if (!reason.startsWith(prefix)) return null;
  let json: unknown;
  try {
    json = JSON.parse(reason.slice(prefix.length));
  } catch {
    throw new Error(`the request's reason is not JSON after "${prefix.trim()}"`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error(`the request's reason has a bad context: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
};

export const sentenceLines = (lines: readonly PassageLine[]): string =>
  lines.map(({ link, sentence }) => `${link.speaker ? `${link.speaker}: ` : ""}${sentence.text} (${sentence.translationEn || "none"})`).join("\n");

export const questionFailures = (questions: readonly { choices: readonly string[]; answer: number }[]): Failure[] => [
  ...(questions.length === 2 ? [] : [{ check: "questions", message: `There are ${questions.length} questions, not 2.` }]),
  ...questions.flatMap((q, i) =>
    q.choices.length === 4 && new Set(q.choices).size === 4 && q.answer >= 0 && q.answer < 4 ? [] : [{ check: "questions", message: `Question ${i + 1} needs four different choices.` }],
  ),
];

export const questionLines = (questions: readonly { question: string; choices: readonly string[]; answer: number }[]): string =>
  questions
    .map(({ question, choices, answer }, i) => `${i + 1}. ${question}\n   correct: ${choices[answer]}\n   wrong: ${choices.filter((_, j) => j !== answer).join(" / ")}`)
    .join("\n");
