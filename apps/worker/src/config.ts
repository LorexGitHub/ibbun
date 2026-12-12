import { z } from "zod";

export const SsmPath = z.string().min(1).max(1011).startsWith("/");

const Config = z.strictObject({
  DATABASE_URL: z.string().min(1).max(2048).regex(/^postgres(ql)?:\/\/\S+$/),
  SSM_PARAMETER_PATH: SsmPath.optional(),
});

export type WorkerConfig = z.infer<typeof Config>;

export const parseConfig = (env: Record<string, string | undefined>): WorkerConfig => {
  const config = Config.safeParse({ DATABASE_URL: env.DATABASE_URL, SSM_PARAMETER_PATH: env.SSM_PARAMETER_PATH });
  if (!config.success) throw new Error(`invalid worker environment:\n${z.prettifyError(config.error)}`);
  return config.data;
};
