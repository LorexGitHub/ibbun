import { randomUUID } from "node:crypto";
import { LearnerId } from "@ibbun/shared";
import type { AuthLog } from "./events.ts";
import { LearnerNotFound, normalizeEmail, parseDeactivated, parseRole, type Learner, type Learners, type NewLearner } from "./learners.ts";
import { parseOrThrow } from "./parse.ts";
import { NewLearnerInput } from "./schemas.ts";
import { changePreferences, DEFAULT_PREFERENCES, type Preferences } from "./preferences.ts";

export interface FakeLearners extends Learners {
  add(learner: NewLearner): Promise<Learner>;
}

export const createFakeLearners = (log: AuthLog = () => undefined): FakeLearners => {
  const learners = new Map<LearnerId, Learner>();
  const prefs = new Map<LearnerId, Preferences>();
  const mustGet = (id: LearnerId) => {
    const learner = learners.get(id);
    if (!learner) throw new LearnerNotFound(id);
    return learner;
  };

  return {
    async add(input) {
      const { email, role = "learner", guest = false } = parseOrThrow(NewLearnerInput, input);
      const learner: Learner = {
        id: parseOrThrow(LearnerId, randomUUID()),
        email: normalizeEmail(email),
        role,
        deactivated: false,
        guest,
        createdAt: new Date(),
      };
      learners.set(learner.id, learner);
      prefs.set(learner.id, DEFAULT_PREFERENCES);
      return { ...learner };
    },
    async get(id) {
      const learner = learners.get(id);
      return learner ? { ...learner } : null;
    },
    async findByEmail(email) {
      const wanted = normalizeEmail(email);
      const learner = [...learners.values()].find((l) => l.email === wanted);
      return learner ? { ...learner } : null;
    },
    async setRole(id, role) {
      const valid = parseRole(role);
      mustGet(id).role = valid;
      log({ type: "role-changed", learnerId: id, role: valid });
    },
    async setDeactivated(id, flag) {
      const deactivated = parseDeactivated(flag);
      mustGet(id).deactivated = deactivated;
      log({ type: deactivated ? "deactivated" : "reactivated", learnerId: id });
    },
    async preferences(id) {
      mustGet(id);
      return prefs.get(id)!;
    },
    async changePreferences(id, change) {
      mustGet(id);
      const next = changePreferences(prefs.get(id)!, change);
      prefs.set(id, next);
      return next;
    },
  };
};
