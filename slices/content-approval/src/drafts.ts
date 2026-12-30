import type { Authoring, RecordTable, Row } from "@ibbun/content-graph/authoring";
import type { Texts } from "@ibbun/progress";
import { grammarFieldsDrafts, type GrammarFieldsDraft } from "../rubrics/grammar-fields/index.ts";
import { practiceTextDrafts, type PracticeTextDraft } from "../rubrics/practice-text/index.ts";
import { batchTextDrafts, type BatchTextDraft } from "../rubrics/batch-text/index.ts";

export type Rec = { table: RecordTable; id: string };

export type ExampleDraft = {
  kind: "example";
  primary: Rec;
  records: Rec[];
  example: Row<"example">;
  sentence: Row<"sentence">;
  answers: Row<"exampleAnswer">[];
};

export type ExplanationDraft = {
  kind: "japanese-explanation";
  primary: Rec;
  records: Rec[];
  explanation: Row<"japaneseExplanation">;
};

export type Draft = ExampleDraft | ExplanationDraft | GrammarFieldsDraft | BatchTextDraft | PracticeTextDraft;

export const RUBRIC_KIND: Record<string, Draft["kind"] | undefined> = {
  examples: "example",
  answer_data: "example",
  explanation: "japanese-explanation",
  "grammar-fields": "grammar-fields",
  "batch-text": "batch-text",
  "practice-text": "practice-text",
};

const rec = (table: RecordTable, id: string): Rec => ({ table, id });

const provenanceOfRun = async (a: Authoring, runId: string): Promise<string[]> =>
  (await a.pick("provenance", ["id", "source"]))
    .filter((p) => p.source.kind === "generated" && p.source.generationRunId === runId)
    .map((p) => p.id);

const inEachProvenance = async <T>(ids: string[], read: (provenanceId: string) => Promise<T[]>): Promise<T[]> =>
  (await Promise.all(ids.map(read))).flat();

export const exampleDraft = async (a: Authoring, example: Row<"example">, answers: "draft" | "approved" = "draft"): Promise<ExampleDraft> => {
  const [sentence] = await a.rows("sentence", { id: example.sentenceId });
  if (!sentence) throw new Error(`Example ${example.id} has no Sentence`);
  const unitAnswers = (await a.rows("exampleAnswer", { exampleId: example.id })).filter((x) => x.approval === answers);
  const links = [
    ...(await a.rows("sentenceUsesWord", { sentenceId: sentence.id })).map((l) => rec("sentenceUsesWord", l.id)),
    ...(await a.rows("sentenceDemonstratesGrammar", { sentenceId: sentence.id })).map((l) => rec("sentenceDemonstratesGrammar", l.id)),
  ];
  const primary = rec("example", example.id);
  const records = [rec("sentence", sentence.id), ...unitAnswers.map((x) => rec("exampleAnswer", x.id)), ...links, primary];
  return { kind: "example", primary, records, example, sentence, answers: unitAnswers };
};

export const draftsOfRun = async (a: Authoring, texts: Texts, requestKind: string, runId: string): Promise<Draft[]> => {
  const kind = RUBRIC_KIND[requestKind];
  if (!kind) throw new Error(`no rubric for Generation Request kind "${requestKind}"`);
  if (kind === "grammar-fields") return grammarFieldsDrafts(a, runId);
  if (kind === "batch-text") return batchTextDrafts(a, texts, runId);
  if (kind === "practice-text") return practiceTextDrafts(a, texts, runId);
  // why: this reads the whole provenance table, which costs real money on DSQL, so the texts above must not reach it
  const ids = await provenanceOfRun(a, runId);
  if (kind === "example") {
    const examples = await inEachProvenance(ids, (provenanceId) => a.rows("example", { provenanceId, approval: "draft" }));
    return Promise.all(examples.map((example) => exampleDraft(a, example)));
  }
  const explanations = await inEachProvenance(ids, (provenanceId) => a.rows("japaneseExplanation", { provenanceId, approval: "draft" }));
  return explanations.map((explanation) => {
    const primary = rec("japaneseExplanation", explanation.id);
    return { kind, primary, records: [primary], explanation };
  });
};
