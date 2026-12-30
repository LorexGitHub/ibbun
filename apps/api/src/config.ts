import { isShowcase } from "@ibbun/shared";
import { z } from "zod";
import type { Env } from "./api.ts";

const Port = z
  .string()
  .regex(/^[0-9]{1,5}$/, "API_PORT must be a port number")
  .transform(Number)
  .pipe(z.number().int().min(1).max(65535));

const ConfigEnv = z.strictObject({
  DATABASE_URL: z.url({ error: "DATABASE_URL is not set or not a URL", protocol: /^postgres(ql)?$/ }).max(2048),
  APP_URL: z.url({ error: "APP_URL is not set or not a URL" }).max(2048),
  SHOWCASE: z.enum(["1", "0"]).optional(),
  SHOWCASE_STORIES: z.enum(["1", "0"]).optional(),
  API_PORT: Port.optional(),
});

export type ApiConfig = { databaseUrl: string; appUrl: string; port: number | undefined; showcase: boolean };

const KEYS = ["DATABASE_URL", "APP_URL", "SHOWCASE", "SHOWCASE_STORIES", "API_PORT"] as const;

export const parseApiConfig = (env: Env): ApiConfig => {
  const present = Object.fromEntries(KEYS.flatMap((key) => (env[key] === undefined ? [] : [[key, env[key]]])));
  const parsed = ConfigEnv.safeParse(present);
  if (!parsed.success) throw new Error(`Invalid API environment: ${parsed.error.issues.map((i) => `${i.path.join(".") || "env"}: ${i.message}`).join("; ")}`);
  return { databaseUrl: parsed.data.DATABASE_URL, appUrl: parsed.data.APP_URL, port: parsed.data.API_PORT, showcase: isShowcase(parsed.data.SHOWCASE) };
};
