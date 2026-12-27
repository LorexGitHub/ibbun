import { z } from "zod";
import type { Authoring } from "@ibbun/content-graph/authoring";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import { defineJob, handler, type JobHandler, type Jobs } from "@ibbun/jobs";
import type { Nlp } from "@ibbun/nlp";
import { downloadGrammarSources, type GrammarSources } from "./download.ts";
import { publishHanabira } from "./publish.ts";
import { finishSeed, seedGrammar, type SeedExample, type SeedPoint } from "./seed.ts";
import { mapLimited } from "../tatoeba/tokens.ts";
import { withOffsets } from "./tokens.ts";

export type GrammarSeedDeps = {
  nlp: Nlp;
  jobs: Pick<Jobs, "enqueue">;
  authoring: Authoring;
  transact: <T>(work: (authoring: Authoring) => Promise<T>) => Promise<T>;
  download?: () => Promise<GrammarSources>;
};

export const GrammarSeed = defineJob("import.grammar-seed", z.strictObject({}));

const TOKENIZE_CONCURRENCY = 16;

const tokenized = async (nlp: Nlp, text: string, translationEn: string): Promise<SeedExample> => ({ text, translationEn, tokens: withOffsets(await nlp.tokenize(text)) });

const hanabiraPoint = async (nlp: Nlp, point: GrammarSources["hanabira"][number]): Promise<SeedPoint> => ({
  ...point,
  examples: await mapLimited(point.examples, 1, (e) => tokenized(nlp, e.text, e.translationEn)),
});

const tanosPoint = ({ key, level, title }: GrammarSources["tanos"][number]): SeedPoint => ({ key, level, title, meaning: "", notes: null, formation: [], examples: [] });

const proposeMerges = async ({ authoring, jobs }: GrammarSeedDeps, hanabiraIds: string[]) => {
  for (const targetId of hanabiraIds) {
    const request = await authoring.requestGeneration({ targetId, kind: "merge_proposal", reason: "grammar seed" });
    await jobs.enqueue(ContentGenerate, { requestId: request.id });
  }
};

export const runGrammarSeed = async (deps: GrammarSeedDeps): Promise<boolean> => {
  const { download = downloadGrammarSources } = deps;
  const sources = await download();
  const hanabira = await mapLimited(sources.hanabira, TOKENIZE_CONCURRENCY, (point) => hanabiraPoint(deps.nlp, point));
  const tanos = sources.tanos.map(tanosPoint);
  const ids = await seedGrammar(deps.transact, { hanabira: { version: sources.hanabiraCommit, points: hanabira }, tanos: { version: sources.tanosSnapshot, points: tanos } });
  if (!ids) return false;
  await proposeMerges(deps, ids);
  await finishSeed(deps.transact);
  return true;
};

export const grammarSeedJob = (exclusively: (work: (deps: GrammarSeedDeps) => Promise<void>) => Promise<void>): JobHandler =>
  handler(GrammarSeed, () =>
    exclusively(async (deps) => {
      await runGrammarSeed(deps);
      await publishHanabira(deps);
    }),
  );
