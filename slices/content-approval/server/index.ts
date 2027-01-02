import { Hono } from "hono";
import { createAuthoring } from "@ibbun/content-graph/authoring";
import { ContentReview } from "@ibbun/content-graph/jobs";
import { createDb } from "@ibbun/db";
import { createSqsJobsFromEnv, handler } from "@ibbun/jobs";
import { createLearnerAuth, learnerConfigFromEnv } from "@ibbun/learner";
import { createLlmFromEnv } from "@ibbun/llm";
import { createMail, mailConfigFromEnv } from "@ibbun/mail";
import { createSudachiNlp } from "@ibbun/nlp";
import { createProgress, createTexts } from "@ibbun/progress";
import { createConfidenceApi } from "../confidence/api.ts";
import { DEFAULT_CONFIDENCE } from "../confidence/config.ts";
import { createSamplingApi } from "../sampling/api.ts";
import { DEFAULT_SAMPLING } from "../sampling/config.ts";
import { createPostgresStore } from "../sampling/postgres.ts";
import { createSampling } from "../sampling/sampler.ts";
import { DEFAULT_CONFIG } from "../src/config.ts";
import { once, required as requiredSetting } from "../src/lazy.ts";
import { createQueueApi } from "../src/queue-api.ts";
import { reviewRun } from "../src/review-job.ts";

const env = process.env;

const required = (name: string) => requiredSetting(env, name);

const db = createDb(required("DATABASE_URL"));
const authoring = createAuthoring(db);

const queueJobs = createSqsJobsFromEnv(env);

const progress = createProgress(db);
const texts = createTexts(db);
const sampling = createSampling({ store: createPostgresStore(db), authoring, progress, jobs: queueJobs, config: DEFAULT_SAMPLING });

const reviewDeps = once(() => ({
  authoring,
  jobs: queueJobs,
  nlp: createSudachiNlp({ url: required("SUDACHI_URL") }),
  llm: createLlmFromEnv(env),
  config: DEFAULT_CONFIG,
  sampling,
  progress,
  texts,
}));

const sessions = once(
  () =>
    createLearnerAuth({
      db,
      mail: createMail(mailConfigFromEnv(env)),
      config: learnerConfigFromEnv(env),
      studyData: [],
    }).sessions,
);

const resolver = { resolve: (headers: Headers) => sessions().resolve(headers) };

export const api = new Hono()
  .route("/", createQueueApi({ authoring, sessions: resolver }))
  .route("/sampling", createSamplingApi({ authoring, sampling, sessions: resolver }))
  .route("/confidence", createConfidenceApi({ authoring, texts, sessions: resolver, now: () => new Date(), config: DEFAULT_CONFIDENCE }));

export const jobs = [handler(ContentReview, (payload) => reviewRun(reviewDeps(), payload))];
