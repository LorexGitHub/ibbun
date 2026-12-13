import type { Authoring } from "@ibbun/content-graph/authoring";
import { sentenceUsesWord, supersededBy, type Inputs } from "./derive.ts";
import { replaceDerivedLinks, type Changes } from "./replace.ts";

export const DERIVED_PROCESS_VERSION = "1";

const JPN_INDICES_PROCESS = "refresh";

const live = { approval: "approved", retired: false } as const;

const readInputs = async (a: Authoring): Promise<Inputs> => {
  const [wordRows, forms, readings, sentences, uses, derived] = await Promise.all([
    a.rows("word"),
    a.rows("wordForm", { retired: false }),
    a.rows("wordReading", { retired: false }),
    a.rows("sentence", live),
    a.rows("sentenceUsesWord"),
    a.rows("provenance"),
  ]);
  const rebuilt = new Set(derived.filter((p) => p.source.kind === "derived" && p.source.process !== JPN_INDICES_PROCESS).map((p) => p.id));
  return {
    words: new Set(wordRows.filter((w) => !w.retired && w.approval === "approved").map((w) => w.id)),
    retiredWords: new Set(wordRows.filter((w) => w.retired).map((w) => w.id)),
    usuallyKana: new Set(wordRows.filter((w) => w.usuallyKana).map((w) => w.id)),
    forms,
    readings,
    sentences,
    coveredSentences: new Set(uses.filter((u) => !rebuilt.has(u.provenanceId)).map((u) => u.sentenceId)),
  };
};

export const rebuildDerivedLinks = async ({ authoring }: { authoring: Authoring }): Promise<Changes> => {
  const inputs = await readInputs(authoring);
  const version = DERIVED_PROCESS_VERSION;
  const results = [
    await replaceDerivedLinks(authoring, "sentenceUsesWord", { name: "sentence-uses-word", version, licence: "ibbun", keeps: [JPN_INDICES_PROCESS] }, sentenceUsesWord(inputs)),
    await replaceDerivedLinks(authoring, "wordSupersededBy", { name: "superseded-by", version, licence: "edrdg" }, supersededBy(inputs)),
  ];
  return { added: results.reduce((n, r) => n + r.added, 0), removed: results.reduce((n, r) => n + r.removed, 0) };
};
