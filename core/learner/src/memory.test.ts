import { createMemory, LearnerId } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { createLearnerClient } from "./learner-client.ts";
import { createMemoryAuth, learnersIn } from "./memory.ts";

const setUp = async () => {
  const memory = createMemory();
  const auth = await createMemoryAuth(memory);
  const send = (path: string, init?: RequestInit) => auth.authHandler(new Request(`http://app.test/api/auth${path}`, init));
  const client = createLearnerClient({ fetch: (async (path: string, init?: RequestInit) => auth.authHandler(new Request(`http://app.test${path}`, init))) as typeof fetch });
  return { memory, auth, client, send };
};

describe("the Learner of a trial", () => {
  it("is logged in as a plain Learner that only this memory knows", async () => {
    const { memory, auth, client } = await setUp();
    const session = await client.session();
    if (!session.ok || !session.data) throw new Error("the trial has no session");
    const { learnerId } = session.data;
    expect(LearnerId.safeParse(learnerId).success).toBe(true);
    expect(session).toEqual({ ok: true, data: { learnerId, email: "trial@ibbun.invalid", role: "learner" } });
    expect(await auth.sessions.resolve(new Headers())).toEqual({ learnerId, role: "learner" });
    expect((await learnersIn(memory).get(learnerId))!.email).toBe("trial@ibbun.invalid");
    expect(await learnersIn(createMemory()).get(learnerId)).toBeNull();
  });

  it("reads and changes preferences", async () => {
    const { client } = await setUp();
    expect(await client.preferences()).toMatchObject({ ok: true, data: { batchSize: 5 } });
    expect(await client.changePreferences({ batchSize: 3 })).toMatchObject({ ok: true, data: { batchSize: 3, furigana: "mixed" } });
    expect(await client.preferences()).toMatchObject({ ok: true, data: { batchSize: 3 } });
  });

  it("refuses a malformed preference change and keeps the old value", async () => {
    const { client, send } = await setUp();
    const put = (body: string, type = "application/json") => send("/preferences", { method: "PUT", headers: { "content-type": type }, body });
    expect((await put('{"batchSize":0}')).status).toBe(400);
    expect((await put("{")).status).toBe(400);
    expect((await put("{}", "text/plain")).status).toBe(415);
    expect((await put(JSON.stringify({ x: "あ".repeat(400) }))).status).toBe(413);
    expect(await client.preferences()).toMatchObject({ data: { batchSize: 5 } });
  });

  it("answers every account action with a way out: sign up", async () => {
    const { client } = await setUp();
    const refused = { ok: false, status: 403, message: "Sign up to use this. You're trying ibbun without an account." };
    expect(await client.signUp("a@x.test", "a long and unusual passphrase")).toEqual(refused);
    expect(await client.deleteAccount("x")).toEqual(refused);
  });
});
