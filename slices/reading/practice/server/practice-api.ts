import { Hono } from "hono";
import type { ContentGraph, ReadingPassage } from "@ibbun/content-graph";
import { PracticeGenerate } from "@ibbun/content-graph/jobs";
import type { Jobs } from "@ibbun/jobs";
import type { ClearedLevels, Progress, Texts } from "@ibbun/progress";
import { isShowcase, JLPT_LEVELS, type LearnerId, type JlptLevel } from "@ibbun/shared";
import { IdParams, NoParams, NoQuery, readBody, readInput, reject } from "../../server/input.ts";
import type { ReadingEnv } from "../../server/learner-guard.ts";
import { textView, type Reader } from "../../server/text.ts";
import { PracticeRequest, type Library, type PracticeOptions, type PracticeResult } from "../contract.ts";

export type PracticeConfig = {
  dailyLimit: number;
  waitMs: number;
  pollMs: number;
};

export const DEFAULT_PRACTICE: PracticeConfig = { dailyLimit: 5, waitMs: 20_000, pollMs: 1_000 };

export type PracticeRuntime = {
  jobs: Pick<Jobs, "enqueue">;
  newId: () => string;
  sleep: (ms: number) => Promise<void>;
  config: PracticeConfig;
};

export type PracticeDeps = PracticeRuntime & {
  contentGraph: ContentGraph;
  progress: Progress;
  texts: Texts;
  clearedLevels: ClearedLevels;
  now: () => Date;
  readerFor: (learnerId: LearnerId, passage: ReadingPassage, level: JlptLevel) => Promise<Reader>;
};

const notFound = { message: "no such text" };

export const createPracticeApi = ({ contentGraph, progress, texts, clearedLevels, jobs, now, newId, sleep, config, readerFor }: PracticeDeps) => {
  const clearedFor = async (learnerId: LearnerId): Promise<JlptLevel[]> => {
    const [path, known] = await Promise.all([contentGraph.pathItems(), progress.known(learnerId)]);
    const at = now();
    const cleared = await Promise.all(
      JLPT_LEVELS.map((level) =>
        clearedLevels.check(learnerId, level, path.filter((i) => i.type === "grammar_point" && i.level === level && !i.suspended).map((i) => i.id), known, at),
      ),
    );
    return JLPT_LEVELS.filter((_, i) => cleared[i]);
  };

  const used = (learnerId: LearnerId) => texts.countLast24h(learnerId, "practice", now());

  const awaitPassage = async (passageId: string): Promise<boolean> => {
    for (let waited = 0; ; waited += config.pollMs) {
      if (await contentGraph.readingPassage(passageId)) return true;
      if (waited + config.pollMs > config.waitMs) return false;
      await sleep(config.pollMs);
    }
  };

  return new Hono<ReadingEnv>()
    .get("/options", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: NoParams });
      if (!input.ok) return reject(c, input);
      const learnerId = c.get("learnerId");
      const body: PracticeOptions = {
        clearedLevels: await clearedFor(learnerId),
        remaining: Math.max(0, config.dailyLimit - (await used(learnerId))),
      };
      return c.json(body);
    })

    .post("/texts", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: NoParams });
      if (!input.ok) return reject(c, input);
      const request = await readBody(c.req, PracticeRequest);
      if (!request.ok) return reject(c, request);
      if (isShowcase(process.env.SHOWCASE)) return c.json({ status: "showcase" } satisfies PracticeResult);
      const learnerId = c.get("learnerId");
      if (!(await clearedFor(learnerId)).includes(request.data.level)) return c.json({ message: "level not cleared" }, 403);
      if ((await used(learnerId)) >= config.dailyLimit) return c.json({ status: "limit" } satisfies PracticeResult);

      const { level, passageType, length, topic } = request.data;
      const passageId = newId();
      const text = await texts.record({ kind: "practice", learnerId, passageId, at: now().toISOString(), level, passageType, length, ...(topic && { topic }) });
      await jobs.enqueue(PracticeGenerate, { learnerId, practiceTextId: text.id, level, kind: "passage" });
      const body: PracticeResult = (await awaitPassage(passageId)) ? { status: "ready", id: text.id } : { status: "waiting" };
      return c.json(body);
    })

    .get("/texts", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: NoParams });
      if (!input.ok) return reject(c, input);
      const mine = await texts.practiceTexts(c.get("learnerId"));
      const entries = await Promise.all(
        mine.map(async ({ id, level, passageType, length, topic, at, passageId }) => ({
          id, level, passageType, length, topic: topic ?? null, at, title: (await contentGraph.readingPassage(passageId))?.title ?? null,
        })),
      );
      const body: Library = { texts: entries.sort((a, b) => b.at.localeCompare(a.at)) };
      return c.json(body);
    })

    .get("/texts/:id", async (c) => {
      const input = readInput(c.req, { query: NoQuery, params: IdParams });
      if (!input.ok) return reject(c, input);
      const learnerId = c.get("learnerId");
      const text = (await texts.practiceTexts(learnerId)).find((t) => t.id === input.data.params.id);
      const passage = text && (await contentGraph.readingPassage(text.passageId));
      if (!passage) return c.json(notFound, 404);
      return c.json(textView(passage, await readerFor(learnerId, passage, text.level), null));
    });
};
