import { createSqsJobsFromEnv } from "@ibbun/jobs";
import { createSudachiNlp } from "@ibbun/nlp";
import type { GrammarSeedDeps } from "./index.ts";

export const required = (env: Record<string, string | undefined>, name: string): string => {
  const value = env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

export const connectGrammarSeed = ({ authoring, transact }: Pick<GrammarSeedDeps, "authoring" | "transact">, env: Record<string, string | undefined>): GrammarSeedDeps => {
  const nlp = createSudachiNlp({ url: required(env, "SUDACHI_URL") });
  return {
    nlp,
    jobs: createSqsJobsFromEnv(env),
    authoring,
    transact,
  };
};
