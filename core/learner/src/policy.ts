import { APIError } from "better-auth/api";
import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import type { AuthLog } from "./events.ts";
import { Email, PASSWORD_MAX, SignUpBody } from "./schemas.ts";
import { hitRateLimit, type RateLimitRule } from "./rate-limit.ts";

const LOGIN = "/sign-in/email";
const SIGN_UP = "/sign-up/email";
export const GUEST = "/sign-in/anonymous";
const LOGIN_FAILED = "email or password is wrong";

// why: login is 5 tries per 15 min per IP and per email; guest login 10 per hour per IP; sign-up, reset and resending verification 3 per hour per IP.
const PER_IP: Record<string, RateLimitRule> = {
  [LOGIN]: { windowSeconds: 15 * 60, max: 5 },
  [SIGN_UP]: { windowSeconds: 3600, max: 3 },
  [GUEST]: { windowSeconds: 3600, max: 10 },
  "/request-password-reset": { windowSeconds: 3600, max: 3 },
  "/send-verification-email": { windowSeconds: 3600, max: 3 },
};
const PER_EMAIL: Record<string, RateLimitRule> = { [LOGIN]: PER_IP[LOGIN]! };

const Ip = z.union([z.ipv4(), z.ipv6()]);

export const ipOf = (call: { request?: { headers: Headers } } | null | undefined): string | null => {
  const first = call?.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = Ip.safeParse(first);
  return ip.success ? ip.data : null;
};

type Request = { path: string; body?: Record<string, unknown>; request?: { headers: Headers } };

const limit = async (db: DbOrTx, now: Date, key: string, rule: RateLimitRule | undefined) => {
  const blocked = rule && (await hitRateLimit(db, key, rule, now));
  if (blocked) {
    throw new APIError("TOO_MANY_REQUESTS", { message: "too many tries; wait and try again" }, {
      "Retry-After": String(blocked.retryAfter),
    });
  }
};

const rateLimit = async (call: Request, db: DbOrTx, now: Date) => {
  const { path, body } = call;
  const ip = ipOf(call);
  if (ip) await limit(db, now, `ip:${ip}:${path}`, PER_IP[path]);
  const email = Email.safeParse(body?.email);
  if (email.success) await limit(db, now, `email:${email.data.toLowerCase()}:${path}`, PER_EMAIL[path]);
};

export const guardRequest = async (ctx: Request, { db, now }: { db: DbOrTx; now: () => Date }) => {
  await rateLimit(ctx, db, now());
  if (ctx.path === SIGN_UP) {
    const body = SignUpBody.safeParse(ctx.body);
    if (!body.success) throw new APIError("BAD_REQUEST", { message: z.prettifyError(body.error) });
  }
  if (ctx.path === "/delete-user" && !z.string().min(1).max(PASSWORD_MAX).safeParse(ctx.body?.password).success) {
    throw new APIError("BAD_REQUEST", { message: "enter your password to delete the account" });
  }
  if (ctx.path === "/change-password") return { context: { body: { ...ctx.body, revokeOtherSessions: true } } };
};

export const answerFailedLogin = (request: Request["request"] & { url: string }, response: Response, log: AuthLog) => {
  if (!new URL(request.url).pathname.endsWith(LOGIN) || response.ok || response.status === 429) return response;
  log({ type: "login-failed", ip: ipOf({ request }) });
  return Response.json({ code: "LOGIN_FAILED", message: LOGIN_FAILED }, { status: 401 });
};

const Claims = z.record(z.string(), z.unknown());

const emailClaim = (jwt: string): string | undefined => {
  const payload = jwt.split(".")[1];
  if (payload === undefined) return undefined;
  try {
    const claims = Claims.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    const email = Email.safeParse(claims.success ? claims.data.email : undefined);
    return email.success ? email.data : undefined;
  } catch {
    return undefined;
  }
};

export const oldEmailOfChange = (
  ctx: { path?: string; query?: Record<string, unknown> } | null | undefined,
  newEmail: string,
): string | undefined => {
  const token = ctx?.path === "/verify-email" ? ctx.query?.token : undefined;
  const old = typeof token === "string" ? emailClaim(token) : undefined;
  return old !== undefined && old !== newEmail ? old : undefined;
};
