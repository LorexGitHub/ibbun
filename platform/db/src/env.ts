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

export type DbEnv = z.infer<typeof DbEnv>;

const reject = (error: z.ZodError): never => {
  throw new Error(`invalid database configuration: ${z.prettifyError(error)}`);
};

const pick = (env: NodeJS.ProcessEnv, schema: { shape: object }) =>
  Object.fromEntries(Object.entries(env).filter(([key]) => key in schema.shape));

export const parseDbEnv = (env: NodeJS.ProcessEnv): DbEnv => {
  const parsed = DbEnv.safeParse(pick(env, DbEnv));
  return parsed.success ? parsed.data : reject(parsed.error);
};

export const parseTuningEnv = (env: NodeJS.ProcessEnv) => {
  const parsed = TuningEnv.safeParse(pick(env, TuningEnv));
  return parsed.success ? parsed.data : reject(parsed.error);
};

export const parseCliArgs = (args: string[]): void => {
  const parsed = z.tuple([]).safeParse(args);
  if (!parsed.success) throw new Error(`migrate takes no arguments, got: ${args.join(" ")}`);
};

export const parseOptions = (options: { max?: number; iamRegion?: string }) => {
  const max = options.max === undefined ? undefined : PoolMax.safeParse(options.max);
  if (max && !max.success) throw new Error(`pool max must be an integer from 1 to ${POOL_MAX_LIMIT}, got ${options.max}`);
  const iamRegion = options.iamRegion || undefined;
  const region = iamRegion === undefined ? undefined : IamRegion.safeParse(iamRegion);
  if (region && !region.success) throw new Error(`iamRegion ${z.prettifyError(region.error)}`);
  return { max: max?.data, iamRegion: region?.data };
};
