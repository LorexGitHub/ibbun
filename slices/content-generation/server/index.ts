import { BatchTextGenerate, ContentGenerate, PracticeGenerate } from "@ibbun/content-graph/jobs";
import { createAuthoring } from "@ibbun/content-graph/authoring";
import { createDb } from "@ibbun/db";
import { createSqsJobsFromEnv, handler } from "@ibbun/jobs";
import { createLlmFromEnv } from "@ibbun/llm";
import { createProgress, createTexts } from "@ibbun/progress";
import { loadGenerationConfig } from "./config.ts";
import { contentGeneration, type ContentGeneration } from "./generate.ts";

// why: apps/api loads this module too, so nothing may connect until the worker runs a job
let generation: Promise<ContentGeneration> | undefined;
const connect = async (): Promise<ContentGeneration> => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = createDb(url);
  return contentGeneration({
    auth: createAuthoring(db),
    llm: createLlmFromEnv(process.env),
    jobs: createSqsJobsFromEnv(process.env),
    progress: createProgress(db),
    texts: createTexts(db),
    config: loadGenerationConfig(process.env),
  });
};

const connected = () =>
  (generation ??= connect().catch((error) => {
    generation = undefined;
    throw error;
  }));

export const jobs = [
  handler(ContentGenerate, async (payload) => (await connected()).generate(payload)),
  handler(BatchTextGenerate, async (payload) => (await connected()).requestBatchText(payload)),
  handler(PracticeGenerate, async (payload) => (await connected()).requestPracticeText(payload)),
];
