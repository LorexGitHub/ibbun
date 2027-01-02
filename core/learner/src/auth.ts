import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { anonymous } from "better-auth/plugins/anonymous";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";
import type { SessionResolver } from "@ibbun/auth";
import type { Db } from "@ibbun/db";
import type { Mail } from "@ibbun/mail";
import { LearnerId } from "@ibbun/shared";
import * as t from "../db/learner-tables.ts";
import type { LearnerConfig } from "./config.ts";
import { consoleAuthLog, type AuthLog } from "./events.ts";
import { createLearners, type Learners } from "./learners.ts";
import { parseOrThrow } from "./parse.ts";
import { PASSWORD_MAX, PASSWORD_MIN, RoleName } from "./schemas.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import { purgeGuests } from "./guests.ts";
import { answerFailedLogin, GUEST, guardRequest, ipOf, oldEmailOfChange } from "./policy.ts";
import { handlePreferences, PREFERENCES_PATH } from "./preferences-endpoint.ts";
import { forgetDeletedLearners, forgetEverywhere, type StudyData } from "./study-data.ts";

export type LearnerAuthOptions = {
  db: Db;
  mail: Mail;
  config: LearnerConfig;
  studyData: StudyData[];
  log?: AuthLog;
  now?: () => Date;
};

export type LearnerAuth = {
  authHandler: (request: Request) => Promise<Response>;
  sessions: SessionResolver;
  learners: Learners;
};

const DAY = 24 * 3600;
const BREACHED = "This password appears in a known data breach. Choose a different one.";
const id = (raw: string) => parseOrThrow(LearnerId, raw);

type Deps = { db: Db; mail: Mail; config: LearnerConfig; studyData: StudyData[]; log: AuthLog; now: () => Date; learners: Learners };

const storage = (db: Db) =>
  ({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { learners: t.learners, loginMethods: t.loginMethods, sessions: t.sessions, verifications: t.verifications },
  }),
  account: { modelName: "loginMethods", fields: { userId: "learnerId" } },
  session: { modelName: "sessions", fields: { userId: "learnerId" }, expiresIn: 30 * DAY, updateAge: DAY },
    verification: { modelName: "verifications", storeIdentifier: "hashed" },
  }) satisfies BetterAuthOptions;

const cleanUpGuests = async ({ db, studyData, log, now }: Deps) => {
  await purgeGuests(db, now());
  await forgetDeletedLearners(db, studyData).catch(() => log({ type: "clean-up-failed" }));
};

const accounts = ({ mail, config, studyData, log }: Deps) =>
  ({
  user: {
    modelName: "learners",
    additionalFields: {
      role: { type: "string", input: false, defaultValue: "learner" },
      deactivated: { type: "boolean", input: false, defaultValue: false },
    },
    changeEmail: { enabled: true },
    deleteUser: {
      enabled: true,
      beforeDelete: (user) => forgetEverywhere(studyData, id(user.id)),
      afterDelete: async (user, request) => {
        const learnerId = id(user.id);
        log({ type: "deleted", learnerId, ip: ipOf({ request }) });
        // why: the account is already gone, and a mail error can name the address
        await mail
          .send({ to: user.email, template: "account-deleted", data: {} })
          .catch(() => log({ type: "mail-failed", learnerId, template: "account-deleted" }));
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: !config.signupOpen || config.showcase,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    password: { hash: hashPassword, verify: verifyPassword },
    resetPasswordTokenExpiresIn: 3600,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url }) => mail.send({ to: user.email, template: "reset-password", data: { url } }),
    onExistingUserSignUp: ({ user }) =>
      mail.send({ to: user.email, template: "already-registered", data: { resetUrl: `${config.appUrl}/reset-password` } }),
    onPasswordReset: async ({ user }, request) =>
      log({ type: "password-reset", learnerId: id(user.id), ip: ipOf({ request }) }),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: false,
    expiresIn: DAY,
    sendVerificationEmail: ({ user, url }) => mail.send({ to: user.email, template: "verify-email", data: { url } }),
  },
  }) satisfies BetterAuthOptions;

const rowHooks = ({ mail, log, learners }: Deps): BetterAuthOptions["databaseHooks"] => ({
  user: {
    create: { after: async (user, ctx) => log({ type: "signed-up", learnerId: id(user.id), ip: ipOf(ctx) }) },
    update: {
      after: async (user, ctx) => {
        const old = oldEmailOfChange(ctx, user.email);
        if (old) await mail.send({ to: old, template: "email-changed", data: { newEmail: user.email } });
      },
    },
  },
  session: {
    create: {
      before: async (session) => ((await learners.get(id(session.userId)))!.deactivated ? false : undefined),
      after: async (session) => log({ type: "logged-in", learnerId: id(session.userId), ip: session.ipAddress || null }),
    },
  },
});

export const createLearnerAuth = ({ db, mail, config, studyData, log = consoleAuthLog, now = () => new Date() }: LearnerAuthOptions): LearnerAuth => {
  const learners = createLearners(db, log);
  const deps: Deps = { db, mail, config, studyData, log, now, learners };

  const auth = betterAuth({
    appName: "ibbun",
    baseURL: `${config.appUrl}/api/auth`,
    basePath: "/api/auth",
    secret: config.secret,
    trustedOrigins: [config.appUrl],
    ...storage(db),
    ...accounts(deps),
    databaseHooks: rowHooks(deps),
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === GUEST && !(config.showcase && config.signupOpen)) throw new APIError("NOT_FOUND", { message: "guest login is off" });
        const changed = await guardRequest(ctx, { db, now });
        if (ctx.path === GUEST) await cleanUpGuests(deps);
        return changed;
      }),
    },
    plugins: [
      haveIBeenPwned({ customPasswordCompromisedMessage: BREACHED }),
      ...(config.showcase ? [anonymous({ emailDomainName: "guest.invalid", disableDeleteAnonymousUser: true })] : []),
    ],
    // why: rate limits live in policy.ts, so Better Auth's own are off.
    rateLimit: { enabled: false },
    advanced: {
      // why: Better Auth skips the origin check under test runners unless told otherwise.
      disableOriginCheck: false,
      useSecureCookies: true,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      database: { generateId: "uuid" },
    },
  });

  const sessions: SessionResolver = {
    async resolve(headers) {
      const found = await auth.api.getSession({ headers });
      return found ? { learnerId: id(found.user.id), role: parseOrThrow(RoleName, found.user.role) } : null;
    },
  };

  return {
    authHandler: async (request) =>
      new URL(request.url).pathname === PREFERENCES_PATH
        ? handlePreferences(request, { sessions, learners, appUrl: config.appUrl })
        : answerFailedLogin(request, await auth.handler(request), log),
    sessions,
    learners,
  };
};
