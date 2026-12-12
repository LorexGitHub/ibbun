import { z } from "zod";
import { reads } from "./parse.ts";
import { Preferences, type PreferencesChange } from "./preferences.ts";

export type { Preferences, PreferencesChange } from "./preferences.ts";

export type Result<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

export type CurrentLearner = { learnerId: string; email: string; role: "learner" | "supervisor" };

export type ActiveSession = {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
};

export type LearnerClientOptions = {
  baseUrl?: string;
  fetch?: typeof fetch;
};

const Text = z.string().min(1).max(2048);
const RawSession = reads(
  z.strictObject({
    token: Text,
    ipAddress: z.string().max(64).nullish(),
    userAgent: z.string().max(2048).nullish(),
    createdAt: Text,
    updatedAt: Text,
  }),
);
const RawCurrent = reads(
  z.strictObject({
    session: reads(z.strictObject({ token: Text })),
    user: reads(z.strictObject({ id: Text, email: Text, role: z.enum(["learner", "supervisor"]) })),
  }),
).nullable();
const RawSessions = z.array(RawSession).max(1000);
const ErrorBody = reads(z.strictObject({ message: z.string().max(2048) }));
const Anything = z.unknown();

type RawCurrentValue = z.infer<typeof RawCurrent>;
type RawSessionValue = z.infer<typeof RawSession>;
type Call = <T>(path: string, schema: z.ZodType<T>, body?: object, method?: "PUT") => Promise<Result<T>>;

const VERIFIED_PAGE = "/login?verified=1";

const caller =
  (baseUrl: string, send: typeof fetch): Call =>
  async <T>(path: string, schema: z.ZodType<T>, body?: object, method = body ? "POST" : "GET") => {
    const response = await send(`${baseUrl}${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body && JSON.stringify(body),
      credentials: "same-origin",
    });
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = ErrorBody.safeParse(json);
      return { ok: false, status: response.status, message: error.success && error.data.message ? error.data.message : response.statusText };
    }
    const data = schema.safeParse(json);
    return data.success ? { ok: true, data: data.data } : { ok: false, status: 502, message: "the server's answer was not understood" };
  };

const done = async (result: Promise<Result<unknown>>): Promise<Result<null>> => {
  const r = await result;
  return r.ok ? { ok: true, data: null } : r;
};

const toCurrent = (raw: RawCurrentValue): CurrentLearner | null =>
  raw && { learnerId: raw.user.id, email: raw.user.email, role: raw.user.role };

const toActive = (current: string | undefined) => (s: RawSessionValue): ActiveSession => ({
  id: s.token,
  ipAddress: s.ipAddress || null,
  userAgent: s.userAgent || null,
  createdAt: s.createdAt,
  lastUsedAt: s.updatedAt,
  current: s.token === current,
});

const session = async (call: Call): Promise<Result<CurrentLearner | null>> => {
  const r = await call("/get-session", RawCurrent);
  return r.ok ? { ok: true, data: toCurrent(r.data) } : r;
};

const listSessions = async (call: Call): Promise<Result<ActiveSession[]>> => {
  const [all, mine] = await Promise.all([call("/list-sessions", RawSessions), call("/get-session", RawCurrent)]);
  if (!all.ok) return all;
  return { ok: true, data: all.data.map(toActive(mine.ok ? mine.data?.session.token : undefined)) };
};

export const createLearnerClient = ({ baseUrl = "/api/auth", fetch: send = globalThis.fetch }: LearnerClientOptions = {}) => {
  const call = caller(baseUrl, send);
  return {
    signUp: (email: string, password: string) =>
      done(call("/sign-up/email", Anything, { email, password, name: email, callbackURL: VERIFIED_PAGE })),
    resendVerification: (email: string) => done(call("/send-verification-email", Anything, { email })),
    tryAsGuest: () => done(call("/sign-in/anonymous", Anything, {})),
    signIn: (email: string, password: string) => done(call("/sign-in/email", Anything, { email, password })),
    signOut: () => done(call("/sign-out", Anything, {})),
    signOutEverywhere: () => done(call("/revoke-sessions", Anything, {})),
    requestPasswordReset: (email: string, redirectTo = "/reset-password") =>
      done(call("/request-password-reset", Anything, { email, redirectTo })),
    resetPassword: (token: string, newPassword: string) => done(call("/reset-password", Anything, { token, newPassword })),
    changePassword: (currentPassword: string, newPassword: string) =>
      done(call("/change-password", Anything, { currentPassword, newPassword })),
    changeEmail: (newEmail: string) => done(call("/change-email", Anything, { newEmail, callbackURL: VERIFIED_PAGE })),
    deleteAccount: (password: string) => done(call("/delete-user", Anything, { password })),
    endSession: (id: string) => done(call("/revoke-session", Anything, { token: id })),
    session: () => session(call),
    preferences: () => call("/preferences", Preferences),
    changePreferences: (change: PreferencesChange) => call("/preferences", Preferences, change, "PUT"),
    listSessions: () => listSessions(call),
  };
};

export type LearnerClient = ReturnType<typeof createLearnerClient>;
