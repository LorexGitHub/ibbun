import { randomUUID } from "node:crypto";
import { SAMPLE_STORIES } from "@ibbun/content-graph";
import type { Authoring, Row } from "@ibbun/content-graph/authoring";
import { sampleStories, type SampleSentence, type SampleStory } from "./stories.ts";

export type Transact = <T>(work: (authoring: Authoring) => Promise<T>) => Promise<T>;
export type SamplesResult = { added: number; missing: string[] };

type Ids = Map<string, string>;
type Life = { approval: "approved"; retired: false; provenanceId: string };

const AUTHOR = "supervisor: sample stories v1";

const idsOf = async (authoring: Authoring, dataset: "jmdict" | "hanabira", keys: string[]): Promise<Ids> => {
  const ids: Ids = new Map();
  // why: one transaction is one connection, which runs one query at a time
  for (const upstreamKey of new Set(keys)) for (const { recordId } of await authoring.rows("sourceKey", { dataset, upstreamKey })) ids.set(upstreamKey, recordId);
  return ids;
};

const offsetsOf = ({ tokens }: SampleSentence) => {
  let end = 0;
  return tokens.map(({ jmdict, ...token }) => {
    const start = end;
    end += token.surface.length;
    return { jmdict, token: { ...token, start, end } };
  });
};

const addSentence = async (authoring: Authoring, sentence: SampleSentence, words: Ids, points: Ids, life: Life): Promise<string> => {
  const sentenceId = randomUUID();
  const placed = offsetsOf(sentence);
  const tokens = placed.map(({ token }) => token);
  const uses = placed.flatMap(({ jmdict, token }): Row<"sentenceUsesWord">[] => {
    const wordId = jmdict && words.get(jmdict);
    return wordId ? [{ id: randomUUID(), sentenceId, wordId, formId: null, readingId: null, senseId: null, spanStart: token.start, spanEnd: token.end, ...life }] : [];
  });
  const shows = sentence.grammar.flatMap(({ hanabira, start, end }): Row<"sentenceDemonstratesGrammar">[] => {
    const grammarPointId = points.get(hanabira);
    return grammarPointId ? [{ id: randomUUID(), sentenceId, grammarPointId, spanStart: start, spanEnd: end, ...life }] : [];
  });
  await authoring.insert("sentence", [{ id: sentenceId, text: tokens.map((t) => t.surface).join(""), translationEn: sentence.translationEn, tokens, unlevelledWordCount: 0, ...life }]);
  if (uses.length) await authoring.insert("sentenceUsesWord", uses);
  if (shows.length) await authoring.insert("sentenceDemonstratesGrammar", shows);
  return sentenceId;
};

const addStory = async (authoring: Authoring, passageId: string, { title, sentences }: SampleStory, words: Ids, points: Ids, life: Life) => {
  await authoring.insert("readingPassage", [{ id: passageId, title, form: "prose", comprehensionQuestions: [], ...life }]);
  for (const [position, sentence] of sentences.entries()) {
    const sentenceId = await addSentence(authoring, sentence, words, points, life);
    await authoring.insert("passageContainsSentence", [{ id: randomUUID(), passageId, sentenceId, position, speaker: null, ...life }]);
  }
};

export const applySampleStories = (transact: Transact): Promise<SamplesResult> =>
  transact(async (authoring) => {
    const stories = sampleStories();
    const [firstId] = SAMPLE_STORIES.passageIds;
    if ((await authoring.rows("readingPassage", { id: firstId })).length) return { added: 0, missing: [] };

    const sentences = stories.flatMap((story) => story.sentences);
    const wordKeys = sentences.flatMap((s) => s.tokens.flatMap(({ jmdict }) => (jmdict ? [jmdict] : [])));
    const pointKeys = sentences.flatMap((s) => s.grammar.map(({ hanabira }) => hanabira));
    const words = await idsOf(authoring, "jmdict", wordKeys);
    const points = await idsOf(authoring, "hanabira", pointKeys);
    const missing = [
      ...[...new Set(wordKeys)].filter((key) => !words.has(key)).map((key) => `jmdict ${key}`),
      ...[...new Set(pointKeys)].filter((key) => !points.has(key)).map((key) => `hanabira ${key}`),
    ];
    if (missing.length) return { added: 0, missing };

    const provenanceId = randomUUID();
    await authoring.insert("provenance", [{ id: provenanceId, source: { kind: "authored", by: AUTHOR }, licence: "ibbun", author: null, sourceUrl: null, inputs: [] }]);
    for (const [i, passageId] of SAMPLE_STORIES.passageIds.entries()) await addStory(authoring, passageId, stories[i]!, words, points, { approval: "approved", retired: false, provenanceId });
    return { added: stories.length, missing: [] };
  });

export const samplesLine = ({ added, missing }: SamplesResult): string =>
  `sample stories: ${missing.length ? `not added, not in the graph: ${missing.join(", ")}` : `${added} added`}`;
