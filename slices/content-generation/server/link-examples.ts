import { randomUUID } from "node:crypto";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import type { Authoring } from "@ibbun/content-graph/authoring";
import type { Jobs } from "@ibbun/jobs";
import { TARGET } from "../kinds/example-sentence/index.ts";

const live = { retired: false } as const;
const katakana = /[ァ-ヶ]/g;
const hiragana = (text: string) => text.replace(katakana, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/**
 * Turns an approved Grammar Point's approved demonstrates-link Sentences into Draft Examples, up to the Example target,
 * and asks for each one's answer data (grammar-points.md#sentence-demonstrates-grammar-point). A Sentence that already
 * has an Example for the point, rejected ones included, is left alone, so a rerun makes nothing new. Returns how many it made.
 */
export const linkExamples = async ({ auth, jobs }: { auth: Authoring; jobs: Jobs }, grammarPointIds: string[]): Promise<number> => {
  let made = 0;
  for (const studyItemId of grammarPointIds) {
    const examples = await auth.rows("example", { studyItemId, ...live });
    const taken = new Set(examples.map((e) => e.sentenceId));
    let room = TARGET - examples.filter((e) => e.approval !== "rejected").length;
    const links = await auth.rows("sentenceDemonstratesGrammar", { grammarPointId: studyItemId, approval: "approved", ...live });
    for (const link of links.sort((a, b) => a.id.localeCompare(b.id))) {
      if (room <= 0) break;
      if (taken.has(link.sentenceId)) continue;
      const [sentence] = await auth.rows("sentence", { id: link.sentenceId, approval: "approved", ...live });
      if (!sentence) continue;
      const [source] = await auth.rows("provenance", { id: sentence.provenanceId });
      if (!source) continue;

      const provenanceId = randomUUID();
      const exampleId = randomUUID();
      const written = sentence.text.slice(link.spanStart, link.spanEnd);
      const reading = hiragana(sentence.tokens.filter((t) => t.start >= link.spanStart && t.end <= link.spanEnd).map((t) => t.reading).join(""));
      await auth.insert("provenance", [
        { id: provenanceId, source: { kind: "derived", process: "demonstrates-link-example", version: "1" }, licence: source.licence, author: source.author, sourceUrl: source.sourceUrl, inputs: [sentence.id, link.id] },
      ]);
      const life = { approval: "draft", retired: false, provenanceId } as const;
      await auth.insert("example", [
        { id: exampleId, sentenceId: sentence.id, studyItemId, spanStart: link.spanStart, spanEnd: link.spanEnd, targetSenseId: null, hint: null, comprehensionQuestion: null, ...life },
      ]);
      await auth.insert("exampleAnswer", [{ id: randomUUID(), exampleId, kind: "accepted", written, reading: reading || null, message: null, ...life }]);
      const request = await auth.requestGeneration({ targetId: exampleId, kind: "answer_data", reason: "Example from a hanabira Sentence" });
      await jobs.enqueue(ContentGenerate, { requestId: request.id });
      room--;
      made++;
    }
  }
  return made;
};
