import { z } from "zod";

const text = z.string().min(1).max(256).refine((s) => s === s.trim(), "has surrounding whitespace");

export const parseBuildTarget = (argv: readonly string[], targets: readonly [string, ...string[]]): string => {
  const parsed = z.tuple([z.enum(targets)]).safeParse(argv);
  if (!parsed.success) throw new Error(`usage: build-function.mjs ${targets.join("|")}`);
  return parsed.data[0];
};

const output = <T extends z.ZodType>(value: T) => z.strictObject({ sensitive: z.boolean(), type: z.unknown(), value });

const OUTPUTS = {
  web_bucket: output(z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/)),
  distribution_id: output(z.string().regex(/^E[A-Z0-9]{8,24}$/)),
  url: output(z.url({ protocol: /^https$/ })),
};

export type WebOutputs = { bucket: string; distributionId: string; url: string };

export const parseWebOutputs = (json: string): WebOutputs => {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("terraform output -json did not print JSON");
  }
  const all = z.record(z.string(), z.unknown()).safeParse(raw);
  if (!all.success) throw new Error("terraform output -json did not print an object");
  const parsed = z.strictObject(OUTPUTS).safeParse(Object.fromEntries(Object.keys(OUTPUTS).map((name) => [name, all.data[name]])));
  if (!parsed.success) throw new Error(`terraform output is missing a usable web_bucket, distribution_id or url: ${z.prettifyError(parsed.error)}`);
  const { web_bucket, distribution_id, url } = parsed.data;
  return { bucket: web_bucket.value, distributionId: distribution_id.value, url: url.value };
};

const PLACEHOLDER_DATABASE_URL = "postgres://stack:stack@localhost:5432/stack";

export const databaseUrl = (env: Readonly<Record<string, string | undefined>>): string => {
  if (!("DATABASE_URL" in env) || env.DATABASE_URL === undefined) return PLACEHOLDER_DATABASE_URL;
  const parsed = text.pipe(z.url({ protocol: /^postgres(ql)?$/ })).safeParse(env.DATABASE_URL);
  if (!parsed.success) throw new Error("DATABASE_URL is set but is not a postgres:// URL");
  return parsed.data;
};
