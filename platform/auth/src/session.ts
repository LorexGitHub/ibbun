import { LearnerId } from "@ibbun/shared";
import { z } from "zod";

export const Role = z.enum(["learner", "supervisor"]);
export type Role = z.infer<typeof Role>;

export const LearnerSession = z.strictObject({ learnerId: LearnerId, role: Role });
export type LearnerSession = z.infer<typeof LearnerSession>;

export interface SessionResolver {
  resolve(headers: Headers): Promise<unknown>;
}

export const holdsRole = (role: Role, required: Role): boolean => role === required || role === "supervisor";
