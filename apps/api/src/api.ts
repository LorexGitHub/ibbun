import { createDb } from "@ibbun/db";
import { createLearnerAuth, learnerConfigFromEnv } from "@ibbun/learner";
import { createPathData } from "@ibbun/learning-path";
import { createMail, mailConfigFromEnv } from "@ibbun/mail";
import { createStudyData } from "@ibbun/progress";
import type { Hono } from "hono";
import { createApp } from "./app.ts";
import type { ApiConfig } from "./config.ts";
import { slices } from "./slices.generated.ts";

export type Env = Record<string, string | undefined>;

export const createApi = async (config: ApiConfig, env: Env, { poolSize }: { poolSize?: number } = {}): Promise<Hono> => {
  const db = createDb(config.databaseUrl, { max: poolSize });
  const mail = createMail(mailConfigFromEnv(env));
  const { sessions, authHandler } = createLearnerAuth({
    db,
    mail,
    config: learnerConfigFromEnv(env),
    studyData: [createStudyData(db), createPathData(db)],
  });
  return createApp(slices, { db, sessions }, { authHandler, showcase: config.showcase });
};
