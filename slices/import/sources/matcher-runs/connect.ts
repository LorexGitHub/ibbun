import { createSqsJobsFromEnv } from "@ibbun/jobs";
import type { MatcherRunsDeps } from "./index.ts";

export const connectMatcherRuns = ({ authoring }: Pick<MatcherRunsDeps, "authoring">, env: Record<string, string | undefined>): MatcherRunsDeps => ({
  authoring,
  jobs: createSqsJobsFromEnv(env),
});
