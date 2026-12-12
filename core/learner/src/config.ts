import { isShowcase } from "@ibbun/shared";
import { z } from "zod";
import { URL_MAX } from "./schemas.ts";

const Env = z.strictObject({
  AUTH_SECRET: z
    .string({ error: "AUTH_SECRET is not set" })
    .max(512)
    .refine((s) => Buffer.byteLength(s, "utf8") >= 32, "AUTH_SECRET must be at least 32 bytes"),
  APP_URL: z.url({ error: "APP_URL must be a URL" }).max(URL_MAX).transform((url) => new URL(url).origin),
  SIGNUP_OPEN: z.enum(["true", "false"]).default("true"),
  SHOWCASE: z.enum(["1", "0"]).default("0"),
});

export type LearnerConfig = {
  secret: string;
  appUrl: string;
  signupOpen: boolean;
  showcase: boolean;
};

export const learnerConfigFromEnv = (env: Record<string, string | undefined>): LearnerConfig => {
  const ours = Object.fromEntries(Object.keys(Env.shape).map((key) => [key, env[key]]));
  const parsed = Env.safeParse(ours);
  if (!parsed.success) throw new Error(parsed.error.issues.map((i) => i.message).join("; "));
  return {
    secret: parsed.data.AUTH_SECRET,
    appUrl: parsed.data.APP_URL,
    signupOpen: parsed.data.SIGNUP_OPEN === "true",
    showcase: isShowcase(parsed.data.SHOWCASE),
  };
};
