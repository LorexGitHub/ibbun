import { randomBytes } from "node:crypto";
import type { Role } from "@ibbun/auth";
import type { DbOrTx } from "@ibbun/db";
import { addLearner, normalizeEmail, type Learners } from "./learners.ts";
import { hashPassword } from "./password.ts";

export type SeedEnv = {
  NODE_ENV?: string;
  SEED_LEARNER_PASSWORD?: string;
  SEED_SUPERVISOR_PASSWORD?: string;
  SUPERVISOR_EMAIL?: string;
};

const DEV_ACCOUNTS: { email: string; role: Role; password: keyof SeedEnv }[] = [
  { email: "learner@ibbun.test", role: "learner", password: "SEED_LEARNER_PASSWORD" },
  { email: "supervisor@ibbun.test", role: "supervisor", password: "SEED_SUPERVISOR_PASSWORD" },
];

const seedDevAccounts = async (db: DbOrTx, learners: Learners, env: SeedEnv) => {
  const passwords = DEV_ACCOUNTS.map((account) => {
    const password = env[account.password];
    if (!password) throw new Error(`${account.password} is not set`);
    return password;
  });
  for (const [i, account] of DEV_ACCOUNTS.entries()) {
    if (await learners.findByEmail(account.email, db)) continue;
    await addLearner(db, { email: account.email, role: account.role, emailVerified: true, passwordHash: await hashPassword(passwords[i]!) });
  }
};

export const seedAccounts = async (db: DbOrTx, learners: Learners, env: SeedEnv): Promise<string[]> => {
  const report: string[] = [];
  if (env.NODE_ENV === "production") report.push("dev accounts: refused in production");
  else {
    await seedDevAccounts(db, learners, env);
    report.push(`dev accounts: ${DEV_ACCOUNTS.map((a) => a.email).join(", ")}`);
  }
  if (env.SUPERVISOR_EMAIL) {
    const email = normalizeEmail(env.SUPERVISOR_EMAIL);
    const owner = await learners.findByEmail(email, db);
    if (!owner) report.push(`${email}: no account yet; sign up, then run the seed again`);
    else {
      if (owner.role !== "supervisor") await learners.setRole(owner.id, "supervisor", db);
      report.push(`${email}: supervisor`);
    }
  }
  return report;
};

export const grantSupervisor = async (learners: Learners, email: string): Promise<void> => {
  const learner = await learners.findByEmail(email);
  if (!learner) throw new Error(`no account for ${normalizeEmail(email)}`);
  await learners.setRole(learner.id, "supervisor");
};

export const createAccount = async (db: DbOrTx, learners: Learners, rawEmail: string): Promise<string> => {
  const email = normalizeEmail(rawEmail);
  if (await learners.findByEmail(email, db)) throw new Error(`${email} already has an account`);
  const password = randomBytes(18).toString("base64url");
  await addLearner(db, { email, emailVerified: true, passwordHash: await hashPassword(password) });
  return password;
};
