import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Authoring, GenerationRun } from "@ibbun/content-graph/authoring";
import { definePlan, type Kind } from "../kind.ts";
import { subjectOf, type Subject } from "../example-sentence/subject.ts";

export const TEMPLATE_VERSION = "explanation/1";
const WIKTIONARY = "wiktionary-ja";

export const Explanation = z.object({ text: z.string().min(1) });
type Explanation = z.output<typeof Explanation>;

const SYSTEM = `You write short Japanese explanations of grammar patterns for JLPT learners, in the style of a dictionary for learners. Write only in Japanese, in plain kana and common kanji, using only vocabulary and grammar at or below the stated JLPT level. Explain the meaning; do not use the headword itself and do not restate a synonym. Answer only in the requested JSON shape.`;

type Reference = { id: string; text: string };

const existing = (auth: Authoring, grammarPointId: string) => auth.rows("japaneseExplanation", { grammarPointId });

const isWiktionary = async (auth: Authoring, provenanceId: string): Promise<boolean> => {
  const [provenance] = await auth.rows("provenance", { id: provenanceId });
  if (provenance?.source.kind !== "import") return false;
  const [run] = await auth.rows("importRun", { id: provenance.source.importRunId });
  return run?.dataset === WIKTIONARY;
};

/** The ja Wiktionary entry for the Grammar Point, if the seed has one: the reviewer's reference (grammar-points.md#fields). */
const wiktionaryEntries = async (auth: Authoring, grammarPointId: string): Promise<Reference[]> => {
  const found: Reference[] = [];
  for (const e of await existing(auth, grammarPointId)) {
    if (e.approval !== "rejected" && !e.retired && (await isWiktionary(auth, e.provenanceId))) found.push({ id: e.id, text: e.text });
  }
  return found;
};

const write = async (auth: Authoring, grammarPointId: string, subject: Subject, references: Reference[], { text }: Explanation, run: GenerationRun) => {
  const provenanceId = randomUUID();
  await auth.insert("provenance", [
    {
      id: provenanceId,
      source: { kind: "generated", model: run.model, promptTemplateVersion: run.promptTemplateVersion, generationRunId: run.id },
      licence: "ibbun",
      author: null,
      sourceUrl: null,
      inputs: [...subject.recordIds, ...references.map((r) => r.id)],
    },
  ]);
  await auth.insert("japaneseExplanation", [
    { id: randomUUID(), wordSenseId: null, grammarPointId, text, approval: "draft", retired: false, provenanceId },
  ]);
};

/** A Japanese Explanation for a Grammar Point (content-approval.md#what-is-generated). */
export const explanation: Kind = {
  name: "explanation",
  async plan(auth, request, feedback) {
    const subject = await subjectOf(auth, request.targetId);
    if (!subject) return null;
    const references = await wiktionaryEntries(auth, request.targetId);
    const referenceLines = references.map((r) => `Reference, ja Wiktionary (do not copy it): ${r.text}`);
    return definePlan({
      templateVersion: TEMPLATE_VERSION,
      system: SYSTEM,
      prompt: [
        `Write a Japanese explanation of this Grammar Point for a learner at JLPT level ${subject.level}.`,
        ...subject.facts,
        ...referenceLines,
        ...(feedback ? [`The previous attempt was rejected: ${feedback}`] : []),
      ].join("\n"),
      output: Explanation,
      inputs: [...subject.facts, ...referenceLines],
      write: (output, run) => write(auth, request.targetId, subject, references, output, run),
    });
  },
};
