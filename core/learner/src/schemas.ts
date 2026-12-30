import { z } from "zod";

export const EMAIL_MAX = 254;
export const NAME_MAX = 254;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
export const URL_MAX = 2048;

export const Email = z.email().max(EMAIL_MAX);
export const RoleName = z.enum(["learner", "supervisor"]);

export const SignUpBody = z.strictObject({
  email: Email,
  password: z.string().min(1).max(PASSWORD_MAX),
  name: z.string().min(1).max(NAME_MAX),
  callbackURL: z.string().min(1).max(URL_MAX).optional(),
});

export const NewLearnerInput = z.strictObject({
  email: Email,
  role: RoleName.optional(),
  emailVerified: z.boolean().optional(),
  guest: z.boolean().optional(),
  passwordHash: z.string().min(1).max(512).optional(),
});
