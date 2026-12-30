import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Role } from "@ibbun/auth";
import type { Db, DbOrTx } from "@ibbun/db";
import { LearnerId } from "@ibbun/shared";
import * as t from "../db/learner-tables.ts";
import { consoleAuthLog, type AuthLog } from "./events.ts";
import { parseOrThrow } from "./parse.ts";
import { changePreferences, DEFAULT_PREFERENCES, type Preferences } from "./preferences.ts";
import { Email, NewLearnerInput, RoleName } from "./schemas.ts";

export type Learner = {
  id: LearnerId;
  email: string;
  role: Role;
  deactivated: boolean;
  guest: boolean;
  createdAt: Date;
};

export interface Learners {
  get(id: LearnerId, tx?: DbOrTx): Promise<Learner | null>;
  findByEmail(email: string, tx?: DbOrTx): Promise<Learner | null>;
  setRole(id: LearnerId, role: Role, tx?: DbOrTx): Promise<void>;
  setDeactivated(id: LearnerId, deactivated: boolean, tx?: DbOrTx): Promise<void>;
  preferences(id: LearnerId, tx?: DbOrTx): Promise<Preferences>;
  changePreferences(id: LearnerId, change: unknown, tx?: DbOrTx): Promise<Preferences>;
}

export class LearnerNotFound extends Error {
  constructor(id: LearnerId) {
    super(`no Learner ${id}`);
    this.name = "LearnerNotFound";
  }
}

export const normalizeEmail = (email: string) => parseOrThrow(Email, email).toLowerCase();
export const parseRole = (role: unknown): Role => parseOrThrow(RoleName, role);
export const parseDeactivated = (deactivated: unknown): boolean => parseOrThrow(z.boolean(), deactivated);

const toLearner = (row: typeof t.learners.$inferSelect): Learner => ({
  id: parseOrThrow(LearnerId, row.id),
  email: row.email,
  role: row.role,
  deactivated: row.deactivated,
  guest: row.isAnonymous,
  createdAt: row.createdAt,
});

const toPreferences = ({ learnerId: _, updatedAt: __, ...prefs }: typeof t.preferences.$inferSelect): Preferences =>
  prefs;

export const createLearners = (db: Db, log: AuthLog = consoleAuthLog): Learners => {
  const get = async (id: LearnerId, tx: DbOrTx = db) => {
    const [row] = await tx.select().from(t.learners).where(eq(t.learners.id, id));
    return row ? toLearner(row) : null;
  };
  const mustExist = async (id: LearnerId, tx: DbOrTx) => {
    if (!(await get(id, tx))) throw new LearnerNotFound(id);
  };
  const update = async (id: LearnerId, set: Partial<typeof t.learners.$inferInsert>, tx: DbOrTx) => {
    const changed = await tx.update(t.learners).set({ ...set, updatedAt: new Date() }).where(eq(t.learners.id, id)).returning();
    if (!changed.length) throw new LearnerNotFound(id);
  };
  const preferences = async (id: LearnerId, tx: DbOrTx = db) => {
    const [row] = await tx.select().from(t.preferences).where(eq(t.preferences.learnerId, id));
    if (row) return toPreferences(row);
    await mustExist(id, tx);
    return DEFAULT_PREFERENCES;
  };

  return {
    get,
    async findByEmail(email, tx = db) {
      const [row] = await tx.select().from(t.learners).where(eq(t.learners.email, normalizeEmail(email)));
      return row ? toLearner(row) : null;
    },
    async setRole(id, role, tx = db) {
      const valid = parseRole(role);
      await update(id, { role: valid }, tx);
      log({ type: "role-changed", learnerId: id, role: valid });
    },
    async setDeactivated(id, flag, tx = db) {
      const deactivated = parseDeactivated(flag);
      await update(id, { deactivated }, tx);
      if (deactivated) await tx.delete(t.sessions).where(eq(t.sessions.learnerId, id));
      log({ type: deactivated ? "deactivated" : "reactivated", learnerId: id });
    },
    preferences,
    async changePreferences(id, change, tx = db) {
      const next = changePreferences(await preferences(id, tx), change);
      const row = { ...next, updatedAt: new Date() };
      await tx
        .insert(t.preferences)
        .values({ learnerId: id, ...row })
        .onConflictDoUpdate({ target: t.preferences.learnerId, set: row });
      return next;
    },
  };
};

export type NewLearner = {
  email: string;
  role?: Role;
  emailVerified?: boolean;
  guest?: boolean;
  passwordHash?: string;
};

export const addLearner = async (tx: DbOrTx, input: NewLearner): Promise<Learner> => {
  const learner = parseOrThrow(NewLearnerInput, input);
  const [row] = await tx
    .insert(t.learners)
    .values({
      id: randomUUID(),
      email: normalizeEmail(learner.email),
      role: learner.role,
      emailVerified: learner.emailVerified,
      isAnonymous: learner.guest,
    })
    .returning();
  const added = toLearner(row!);
  if (learner.passwordHash) {
    await tx.insert(t.loginMethods).values({
      id: randomUUID(),
      learnerId: added.id,
      accountId: added.id,
      providerId: "credential",
      password: learner.passwordHash,
    });
  }
  return added;
};
