import type { SessionResolver } from "@ibbun/auth";
import type { Memory } from "@ibbun/shared";
import { createFakeLearners } from "./fake-learners.ts";
import { PREFERENCES_PATH, readPreferencesChange } from "./preferences-endpoint.ts";

const SIGN_UP_FIRST = "Sign up to use this. You're trying ibbun without an account.";

export const learnersIn = (memory: Memory) => memory.hold("learner", () => createFakeLearners());

export type MemoryAuth = { sessions: SessionResolver; authHandler: (request: Request) => Promise<Response> };

export const createMemoryAuth = async (memory: Memory): Promise<MemoryAuth> => {
  const learners = learnersIn(memory);
  const { id, email, role } = await learners.add({ email: "trial@ibbun.invalid" });

  const change = async (request: Request): Promise<Response> => {
    const read = await readPreferencesChange(request);
    return "refusal" in read ? read.refusal : Response.json(await learners.changePreferences(id, read.change));
  };

  const answers: Record<string, (request: Request) => Promise<Response>> = {
    "GET /api/auth/get-session": async () => Response.json({ session: { token: id }, user: { id, email, role } }),
    [`GET ${PREFERENCES_PATH}`]: async () => Response.json(await learners.preferences(id)),
    [`PUT ${PREFERENCES_PATH}`]: change,
  };

  return {
    sessions: { resolve: async () => ({ learnerId: id, role }) },
    authHandler: async (request) => {
      const answer = answers[`${request.method} ${new URL(request.url).pathname}`];
      return answer ? answer(request) : Response.json({ message: SIGN_UP_FIRST }, { status: 403 });
    },
  };
};
