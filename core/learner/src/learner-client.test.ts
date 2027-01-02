import { describe, expect, it } from "vitest";
import { createLearnerClient } from "./learner-client.ts";

const answering = (...responses: Response[]) => {
  const requests: Request[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(new URL(String(input), "http://m.test"), init));
    return responses.shift()!;
  }) as typeof fetch;
  return { requests, client: createLearnerClient({ fetch: send }) };
};

describe("learner/client", () => {
  it("posts JSON to /api/auth on the page's own origin, with cookies", async () => {
    const { requests, client } = answering(Response.json({ token: null }));
    expect(await client.signIn("a@x.test", "pw")).toEqual({ ok: true, data: null });
    const [request] = requests;
    expect(request!.url).toBe("http://m.test/api/auth/sign-in/email");
    expect(request!.method).toBe("POST");
    expect(request!.credentials).toBe("same-origin");
    expect(await request!.json()).toEqual({ email: "a@x.test", password: "pw" });
  });

  it("signs up with the email as the name, which the server requires", async () => {
    const { requests, client } = answering(Response.json({}));
    await client.signUp("a@x.test", "pw");
    expect(await requests[0]!.json()).toMatchObject({ email: "a@x.test", name: "a@x.test" });
  });

  it("keeps only the session fields it reads, whatever else the server adds", async () => {
    const body = { session: { token: "t1", id: "s", userId: "u" }, user: { id: "u1", email: "a@x.test", role: "learner", name: "", image: null } };
    expect(await answering(Response.json(body)).client.session()).toEqual({
      ok: true,
      data: { learnerId: "u1", email: "a@x.test", role: "learner" },
    });
  });

  it.each([
    ["a session of the wrong shape", { session: "t1", user: {} }],
    ["a user with an unknown role", { session: { token: "t" }, user: { id: "u", email: "a@x.test", role: "admin" } }],
    ["a user with no email", { session: { token: "t" }, user: { id: "u", role: "learner" } }],
    ["a string", "hello"],
    ["an array", []],
  ])("answers 502 for %s", async (_, body) => {
    expect(await answering(Response.json(body)).client.session()).toMatchObject({ ok: false, status: 502 });
  });

  it.each([
    ["not an array", { token: "t" }],
    ["a session with no token", [{ createdAt: "c", updatedAt: "u" }]],
    ["a session with a number as the IP", [{ token: "t", ipAddress: 5, createdAt: "c", updatedAt: "u" }]],
  ])("answers 502 for a session list that is %s", async (_, body) => {
    expect(await answering(Response.json(body), Response.json(null)).client.listSessions()).toMatchObject({ ok: false, status: 502 });
  });

  it("answers 502 for preferences of the wrong shape or with an extra key", async () => {
    const prefs = { furigana: "on", convertRomaji: true, explanations: "both", batchSize: 5, batchTextEvery: 3, newPerDay: null, reviewsPerDay: 50 };
    expect(await answering(Response.json({ ...prefs, extra: 1 })).client.preferences()).toMatchObject({ ok: false, status: 502 });
    expect(await answering(Response.json({ ...prefs, batchSize: 99 })).client.preferences()).toMatchObject({ ok: false, status: 502 });
    expect(await answering(Response.json(prefs)).client.preferences()).toEqual({ ok: true, data: prefs });
  });

  it("falls back to the status text when the failure message is not a string", async () => {
    const { client } = answering(Response.json({ message: 5 }, { status: 500, statusText: "Server Error" }));
    expect(await client.signOut()).toEqual({ ok: false, status: 500, message: "Server Error" });
  });

  it("reads with GET", async () => {
    const { requests, client } = answering(Response.json(null));
    expect(await client.session()).toEqual({ ok: true, data: null });
    expect(requests[0]!.method).toBe("GET");
  });

  it("passes on the server's message for a failure", async () => {
    const { client } = answering(Response.json({ message: "email or password is wrong" }, { status: 401 }));
    expect(await client.signIn("a@x.test", "pw")).toEqual({ ok: false, status: 401, message: "email or password is wrong" });
  });

  it("falls back to the status text when the failure has no JSON body", async () => {
    const { client } = answering(new Response("bad gateway", { status: 502, statusText: "Bad Gateway" }));
    expect(await client.signOut()).toEqual({ ok: false, status: 502, message: "Bad Gateway" });
  });

  it("passes on a failure to read the session or the session list", async () => {
    const unauthorized = () => Response.json({ message: "log in first" }, { status: 401 });
    expect(await answering(unauthorized()).client.session()).toEqual({ ok: false, status: 401, message: "log in first" });
    expect(await answering(unauthorized(), unauthorized()).client.listSessions()).toEqual({
      ok: false,
      status: 401,
      message: "log in first",
    });
  });

  it("passes on the session's IP and browser, and marks none current once the session has ended", async () => {
    const list = [{ token: "t1", ipAddress: "10.0.0.1", userAgent: "Firefox", createdAt: "c", updatedAt: "u" }];
    const { client } = answering(Response.json(list), Response.json(null));
    expect(await client.listSessions()).toEqual({
      ok: true,
      data: [{ id: "t1", ipAddress: "10.0.0.1", userAgent: "Firefox", createdAt: "c", lastUsedAt: "u", current: false }],
    });
  });

  it("marks no session current when the current session can't be read", async () => {
    const list = [{ token: "t1", createdAt: "c", updatedAt: "u" }];
    const { client } = answering(Response.json(list), Response.json({ message: "?" }, { status: 500 }));
    expect(await client.listSessions()).toEqual({
      ok: true,
      data: [{ id: "t1", ipAddress: null, userAgent: null, createdAt: "c", lastUsedAt: "u", current: false }],
    });
  });
});
