import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { LearnerId } from "@ibbun/shared";
import { createAuthGuards, createFakeSessionResolver, type AuthEnv, type LearnerSession } from "./index.ts";

const idOf = (value: string) => {
  const parsed = LearnerId.safeParse(value);
  if (!parsed.success) throw new Error(parsed.error.message);
  return parsed.data;
};

const learner: LearnerSession = { learnerId: idOf("4f1c2a3e-0000-4000-8000-000000000001"), role: "learner" };
const supervisor: LearnerSession = { learnerId: idOf("4f1c2a3e-0000-4000-8000-000000000002"), role: "supervisor" };

const appWith = () => {
  const sessions = createFakeSessionResolver();
  const { requireLearner, requireRole } = createAuthGuards(sessions);
  const app = new Hono<AuthEnv>();
  app.get("/me", requireLearner(), (c) => c.json(c.get("learner")));
  app.get("/admin", requireRole("supervisor"), (c) => c.json(c.get("learner")));
  app.get("/learners-only", requireRole("learner"), (c) => c.json(c.get("learner")));
  return { app, sessions };
};

describe("requireLearner", () => {
  it("answers 401 without a session", async () => {
    const { app } = appWith();
    expect((await app.request("/me")).status).toBe(401);
  });

  it("answers 401 for a session the resolver does not know", async () => {
    const { app } = appWith();
    expect((await app.request("/me", { headers: { cookie: "session=forged" } })).status).toBe(401);
  });

  it("passes the Learner's session to the route", async () => {
    const { app, sessions } = appWith();
    const res = await app.request("/me", { headers: sessions.signIn(learner) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(learner);
  });

  it("answers 401 once the session has ended", async () => {
    const { app, sessions } = appWith();
    const headers = sessions.signIn(learner);
    sessions.signOut(headers);
    expect((await app.request("/me", { headers })).status).toBe(401);
  });
});

describe("requireRole", () => {
  it("answers 401 without a session", async () => {
    const { app } = appWith();
    expect((await app.request("/admin")).status).toBe(401);
  });

  it("answers 403 for a Learner on a supervisor route", async () => {
    const { app, sessions } = appWith();
    expect((await app.request("/admin", { headers: sessions.signIn(learner) })).status).toBe(403);
  });

  it("lets a Supervisor through a supervisor route", async () => {
    const { app, sessions } = appWith();
    const res = await app.request("/admin", { headers: sessions.signIn(supervisor) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(supervisor);
  });

  it("lets a Supervisor through a learner route, because a Supervisor is also a Learner", async () => {
    const { app, sessions } = appWith();
    expect((await app.request("/learners-only", { headers: sessions.signIn(supervisor) })).status).toBe(200);
  });
});

describe("session parsing in the guard", () => {
  const resolverReturning = (value: unknown) => {
    const { requireLearner } = createAuthGuards({ resolve: async () => value });
    const app = new Hono<AuthEnv>();
    app.get("/me", requireLearner(), (c) => c.json(c.get("learner")));
    return app;
  };

  it("answers 401 when the resolver returns a malformed learner id", async () => {
    expect((await resolverReturning({ learnerId: "nope", role: "learner" }).request("/me")).status).toBe(401);
  });

  it("answers 401 when the resolver returns an unknown role", async () => {
    expect((await resolverReturning({ learnerId: learner.learnerId, role: "root" }).request("/me")).status).toBe(401);
  });

  it("answers 401 when the resolver returns extra keys", async () => {
    expect((await resolverReturning({ ...learner, admin: true }).request("/me")).status).toBe(401);
  });

  it("answers 401 when the resolver returns a non-object", async () => {
    expect((await resolverReturning("learner").request("/me")).status).toBe(401);
  });
});

describe("cookie parsing", () => {
  it("answers 401 for a duplicated session cookie", async () => {
    const { app, sessions } = appWith();
    const cookie = sessions.signIn(learner).get("cookie");
    expect((await app.request("/me", { headers: { cookie: `${cookie}; ${cookie}` } })).status).toBe(401);
  });

  it("answers 401 for a cookie part without a value separator", async () => {
    const { app, sessions } = appWith();
    const cookie = sessions.signIn(learner).get("cookie");
    expect((await app.request("/me", { headers: { cookie: `${cookie}; junk` } })).status).toBe(401);
  });

  it("answers 401 for an empty session cookie", async () => {
    const { app } = appWith();
    expect((await app.request("/me", { headers: { cookie: "fake_session=" } })).status).toBe(401);
  });

  it("answers 401 for an oversized cookie header", async () => {
    const { app, sessions } = appWith();
    const cookie = sessions.signIn(learner).get("cookie");
    expect((await app.request("/me", { headers: { cookie: `${cookie}; pad=${"x".repeat(5000)}` } })).status).toBe(401);
  });

  it("accepts a cookie header of exactly the size limit", async () => {
    const { app, sessions } = appWith();
    const cookie = sessions.signIn(learner).get("cookie")!;
    const padding = "; pad=";
    const header = `${cookie}${padding}${"x".repeat(4096 - cookie.length - padding.length)}`;
    expect(header).toHaveLength(4096);
    expect((await app.request("/me", { headers: { cookie: header } })).status).toBe(200);
    expect((await app.request("/me", { headers: { cookie: `${header}x` } })).status).toBe(401);
  });

  it("skips a cookie part with no name", async () => {
    const { app, sessions } = appWith();
    const cookie = sessions.signIn(learner).get("cookie");
    expect((await app.request("/me", { headers: { cookie: `=junk; ${cookie}` } })).status).toBe(200);
  });

  it("answers 401 for a token the resolver never issued", async () => {
    const { app } = appWith();
    expect((await app.request("/me", { headers: { cookie: "fake_session=never-issued" } })).status).toBe(401);
  });

  it("accepts the session cookie next to unrelated cookies", async () => {
    const { app, sessions } = appWith();
    const cookie = sessions.signIn(learner).get("cookie");
    expect((await app.request("/me", { headers: { cookie: `theme=dark; ${cookie}` } })).status).toBe(200);
  });
});
