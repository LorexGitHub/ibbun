import { createDb } from "@ibbun/db";
import { createLearnerAuth, learnerConfigFromEnv } from "@ibbun/learner";
import { createMail, mailConfigFromEnv } from "@ibbun/mail";
import type { Hono } from "hono";
import { createApp } from "./app.ts";
import type { ApiConfig } from "./config.ts";
import { slices } from "./slices.generated.ts";

export type Env = Record<string, string | undefined>;

export const createApi = async (config: ApiConfig, env: Env, { poolSize }: { poolSize?: number } = {}): Promise<Hono> => {
  const db = createDb(config.databaseUrl, { max: poolSize });
  const mail = createMail(mailConfigFromEnv(env));
  const { sessions, authHandler } = createLearnerAuth({ db, mail, config: learnerConfigFromEnv(env) });
  return createApp(slices, { db, sessions }, { authHandler, showcase: config.showcase });
};
