import { Hono } from "hono";
import type { createAuthGuards } from "@ibbun/auth";
import { headword, type ContentGraph, type DictionaryWord, type GrammarPoint, type ReadingPassage } from "@ibbun/content-graph";
import type { Learners } from "@ibbun/learner";
import type { ClearedLevels, ComprehensionMarks, Lookups, Progress, Texts } from "@ibbun/progress";
import { JlptLevel, samplesFor, storiesFor, type LearnerId, type StudyItemId } from "@ibbun/shared";
import { z } from "zod";
import { LookupRequest, MarkRequest, type EpisodeLists, type GrammarLookup, type LookupView, type MetIn, type ReadResult, type TextView, type WordLookup } from "../contract.ts";
import { facesOf, pointsIn } from "./cards.ts";
import { episodeLists, metIn, readyTexts, sampleLevel, samplesAt } from "./episodes.ts";
import { holdLearnerId, type ReadingEnv } from "./learner-guard.ts";
import { CardParams, IdParams, NoParams, NoQuery, readBody, readInput, reject } from "./input.ts";
import { hasOccurrence, textView, type Reader } from "./text.ts";
import { createPracticeApi, type PracticeRuntime } from "../practice/server/practice-api.ts";

export type ReadingDeps = {
  contentGraph: ContentGraph;
  progress: Progress;
  texts: Texts;
  lookups: Lookups;
  comprehensionMarks: ComprehensionMarks;
  clearedLevels: ClearedLevels;
  learners: Learners;
  guards: ReturnType<typeof createAuthGuards>;
  now: () => Date;
  practice: PracticeRuntime;
};

export const wordLookup = (word: DictionaryWord): WordLookup => ({
  kind: "word",
  label: headword(word),
  reading: word.readings[0]?.text ?? null,
  meanings: word.senses.flatMap((s) => s.glosses).slice(0, 4),
  level: word.level,
});

export const grammarLookup = (point: GrammarPoint, met: boolean): GrammarLookup => ({
  kind: "grammar_point",
  id: point.id,
  pattern: point.title,
  meaning: point.meaning,
  formation: point.formation,
  met,
});

const EpisodesQuery = z.strictObject({ level: JlptLevel.optional() });
const NoBody = z.strictObject({});

const notFound = { message: "no such text" };

type Reads = Pick<ReadingDeps, "contentGraph" | "progress" | "learners">;

const readerFor = async ({ contentGraph, learners }: Reads, learnerId: LearnerId, passage: ReadingPassage, textLevel: JlptLevel | null, batch: readonly StudyItemId[]): Promise<Reader> => {
  const { furigana } = await learners.preferences(learnerId);
  const wordIds = [...new Set(passage.sentences.flatMap((s) => s.words.map((w) => w.wordId)))];
  const levels = new Map(await Promise.all(wordIds.map(async (id) => [id, (await contentGraph.word(id))?.level ?? null] as const)));
  const learned = new Set(batch);
  const points = pointsIn(passage);
  const cards = await facesOf(contentGraph, [...points.filter((id) => learned.has(id)), ...points.filter((id) => !learned.has(id))]);
  return { furigana, textLevel, wordLevel: (id) => levels.get(id) ?? null, batch: learned, cards };
};

const lookupOf = async ({ contentGraph, progress }: Reads, learnerId: LearnerId, { kind, targetId }: Pick<LookupRequest, "kind" | "targetId">): Promise<LookupView | null> => {
  if (kind === "word") {
    const word = await contentGraph.word(targetId);
    return word && wordLookup(word);
  }
  const point = (await contentGraph.studyItem(targetId))?.item;
  return point ? grammarLookup(point, (await progress.introduced(learnerId)).includes(targetId)) : null;
};

export const createReadingApi = (deps: ReadingDeps) => {
  const { contentGraph, progress, texts, lookups, comprehensionMarks, clearedLevels, learners, guards, now, practice } = deps;
  const passageOf = (id: string) => contentGraph.readingPassage(id);

  return new Hono<ReadingEnv>()
    .use(guards.requireLearner())
    .use(holdLearnerId)

    .route(
      "/practice",
      createPracticeApi({ contentGraph, progress, texts, clearedLevels, now, readerFor: (id, passage, level) => readerFor(deps, id, passage, level, []), ...practice }),
    )

    .get("/episodes", async (c) => {
      const input = readInput(c.req, { query: EpisodesQuery, params: NoParams });
      if (!input.ok) return reject(c, input);
      const learnerId = c.get("learnerId");
      const { level } = input.data.query;
      const [mine, unread, learner] = await Promise.all([texts.batchTexts(learnerId), texts.unreadBatchTexts(learnerId), learners.get(learnerId)]);
      const lists = await episodeLists(level ? mine.filter((text) => text.level === level) : mine, new Set(unread.map((t) => t.id)), passageOf);
      const guest = learner?.guest !== false;
      const samples = samplesFor(process.env.SHOWCASE, guest) ? await samplesAt(level, passageOf) : [];
      const body: EpisodeLists = { ...lists, stories: storiesFor(process.env.SHOWCASE, process.env.SHOWCASE_STORIES, guest), samples };
      return c.json(body);
    })

    .get("/met/:id", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: CardParams });
      if (!input.ok) return reject(c, input);
      const { id } = input.data.params;
      if (!(await contentGraph.studyItem(id))) return c.json({ message: "no such card" }, 404);
      const body: MetIn = await metIn(await texts.batchTexts(c.get("learnerId")), id, passageOf);
      return c.json(body);
    })

    .get("/batch-texts/:id", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: IdParams });
      if (!input.ok) return reject(c, input);
      const learnerId = c.get("learnerId");
      const text = (await texts.batchTexts(learnerId)).find((t) => t.id === input.data.params.id);
      const passage = text && (await passageOf(text.passageId));
      if (!text || !passage) return c.json(notFound, 404);
      const reader = await readerFor(deps, learnerId, passage, text.level === "unlevelled" ? null : text.level, text.studyItemIds);
      const marks = (await comprehensionMarks.forText(learnerId, text.id)).map(({ grammarPointId, occurrence, mark }) => ({ grammarPointId, occurrence, mark }));
      const body: TextView = textView(passage, reader, { level: text.level, number: text.episode }, { id: text.id, confidence: text.confidence, marks, story: text.story });
      return c.json(body);
    })

    .post("/batch-texts/:id/marks", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: IdParams });
      if (!input.ok) return reject(c, input);
      const sent = await readBody(c.req, MarkRequest);
      if (!sent.ok) return reject(c, sent);
      const learnerId = c.get("learnerId");
      const text = (await texts.batchTexts(learnerId)).find((t) => t.id === input.data.params.id);
      const passage = text && (await passageOf(text.passageId));
      if (!text || !passage) return c.json(notFound, 404);
      if (!hasOccurrence(passage, sent.data)) return c.json({ message: "no such Grammar Point in this text" }, 404);
      await comprehensionMarks.record({ learnerId, batchTextId: text.id, ...sent.data, at: now().toISOString() });
      const body: MarkRequest = sent.data;
      return c.json(body);
    })

    .post("/batch-texts/:id/read", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: IdParams });
      if (!input.ok) return reject(c, input);
      const sent = await readBody(c.req, NoBody);
      if (!sent.ok) return reject(c, sent);
      const learnerId = c.get("learnerId");
      const text = (await texts.batchTexts(learnerId)).find((t) => t.id === input.data.params.id);
      if (!text || !(await passageOf(text.passageId))) return c.json(notFound, 404);
      await texts.markRead(learnerId, text.id, now());
      const next = (await readyTexts(await texts.unreadBatchTexts(learnerId), passageOf)).sort((a, b) => a.text.at.localeCompare(b.text.at))[0];
      const body: ReadResult = { next: next?.text.id ?? null };
      return c.json(body);
    })

    .get("/passages/:id", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: IdParams });
      if (!input.ok) return reject(c, input);
      const passage = await passageOf(input.data.params.id);
      if (!passage) return c.json(notFound, 404);
      const body: TextView = textView(passage, await readerFor(deps, c.get("learnerId"), passage, sampleLevel(passage.id), []), null);
      return c.json(body);
    })

    .post("/lookups", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: NoParams });
      if (!input.ok) return reject(c, input);
      const body = await readBody(c.req, LookupRequest);
      if (!body.ok) return reject(c, body);
      const { kind, targetId, passageId } = body.data;
      const learnerId = c.get("learnerId");
      if (!(await passageOf(passageId))) return c.json(notFound, 404);
      const view = await lookupOf(deps, learnerId, body.data);
      if (!view) return c.json({ message: `no such ${kind === "word" ? "Word" : "Grammar Point"}` }, 404);
      await lookups.record({ learnerId, kind, targetId, passageId, at: now().toISOString() });
      return c.json(view);
    });
};
