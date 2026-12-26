import { z } from "zod";

const REGION = /^[a-z]{2}(-[a-z]+)+-\d$/;
const POOL_MAX_LIMIT = 100;

export const PoolMax = z.number().int().min(1).max(POOL_MAX_LIMIT);

export const IamRegion = z.string().regex(REGION, "must look like eu-north-1");

export const DatabaseUrl = z
  .string()
  .min(1)
  .max(2048)
  .refine((value) => URL.canParse(value) && /^postgres(ql)?:$/.test(new URL(value).protocol), "must be a postgres:// URL")
  .refine((value) => !URL.canParse(value) || !new URL(value).pathname.slice(1).includes("/"), "must name one database");

const pooled = z
  .string()
  .regex(/^[1-9]\d{0,2}$/, "must be a positive integer")
  .transform(Number)
  .pipe(PoolMax);

const TuningEnv = z.strictObject({
  DATABASE_POOL_MAX: pooled.optional(),
  DATABASE_IAM_REGION: IamRegion.optional(),
});
const DbEnv = TuningEnv.extend({ DATABASE_URL: DatabaseUrl });
const IamRoleArn = z.string().max(2048).regex(/^arn:aws:iam::\d{12}:role\/[\w+=,.@/-]+$/, "must be an IAM role ARN");
const MigrateEnv = DbEnv.extend({ DATABASE_APP_ROLE_ARN: IamRoleArn.optional() });

export type DbEnv = z.infer<typeof DbEnv>;

const reject = (error: z.ZodError): never => {
  throw new Error(`invalid database configuration: ${z.prettifyError(error)}`);
};

const pick = (env: NodeJS.ProcessEnv, schema: { shape: object }) =>
  Object.fromEntries(Object.entries(env).filter(([key]) => key in schema.shape));

const parseEnv = <S extends z.ZodType & { shape: object }>(schema: S, env: NodeJS.ProcessEnv): z.output<S> => {
  const parsed = schema.safeParse(pick(env, schema));
  return parsed.success ? parsed.data : reject(parsed.error);
};

export const parseDbEnv = (env: NodeJS.ProcessEnv): DbEnv => parseEnv(DbEnv, env);

export const parseMigrateEnv = (env: NodeJS.ProcessEnv) => parseEnv(MigrateEnv, env);

export const parseTuningEnv = (env: NodeJS.ProcessEnv) => parseEnv(TuningEnv, env);

export const parseCliArgs = (args: string[]): void => {
  const parsed = z.tuple([]).safeParse(args);
  if (!parsed.success) throw new Error(`migrate takes no arguments, got: ${args.join(" ")}`);
};

const optional = <T>(schema: z.ZodType<T>, value: unknown, message: (error: z.ZodError) => string): T | undefined => {
  if (value === undefined) return undefined;
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(message(parsed.error));
  return parsed.data;
};

export const parseOptions = (options: { max?: number; iamRegion?: string }) => ({
  max: optional(PoolMax, options.max, () => `pool max must be an integer from 1 to ${POOL_MAX_LIMIT}, got ${options.max}`),
  iamRegion: optional(IamRegion, options.iamRegion || undefined, (error) => `iamRegion ${z.prettifyError(error)}`),
});
