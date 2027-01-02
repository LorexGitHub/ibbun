import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAhead, FRESH_MS } from "./ahead.ts";

const ORIGIN = "https://ibbun.example";
const DUE = "/api/reviews/due";

const setUp = () => {
  let sent = 0;
  const send = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(String(++sent)));
  const ahead = createAhead(send, ORIGIN);
  const ask = async (input: RequestInfo | URL, init?: RequestInit) => (await ahead.fetch(input, init)).text();
  return { send, ahead, ask };
};

describe("reads started ahead of their screen", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("hands the screen the answer already under way, once", async () => {
    const { send, ahead, ask } = setUp();
    ahead.start([DUE]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await ask(DUE, { credentials: "same-origin" })).toBe("1");
    expect(send).toHaveBeenCalledTimes(1);
    expect(await ask(DUE)).toBe("2");
  });

  it("matches the same address however it is written, and no other", async () => {
    const { ahead, ask } = setUp();
    ahead.start([DUE, "/api/learn/state"]);
    expect(await ask(`${DUE}?level=N5`)).toBe("3");
    expect(await ask(new URL(DUE, ORIGIN))).toBe("1");
    expect(await ask(new Request(`${ORIGIN}/api/learn/state`))).toBe("2");
  });

  it("forgets what the last place wanted when the Learner goes elsewhere", async () => {
    const { ahead, ask } = setUp();
    ahead.start([DUE]);
    ahead.start([]);
    expect(await ask(DUE)).toBe("2");
  });

  it("forgets every answer when something is saved", async () => {
    const { ahead, ask } = setUp();
    ahead.start([DUE]);
    expect(await ask("/api/reviews/answer", { method: "POST" })).toBe("2");
    expect(await ask(DUE)).toBe("3");
  });

  it("reads nothing ahead while a save is under way, and reads ahead again after it, even if it failed", async () => {
    const { send, ahead } = setUp();
    let fail!: (e: Error) => void;
    send.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const saving = ahead.fetch(new Request(`${ORIGIN}/api/learn/complete`, { method: "POST" }));
    ahead.start([DUE]);
    expect(send).toHaveBeenCalledTimes(1);
    fail(new Error("offline"));
    await expect(saving).rejects.toThrow("offline");
    ahead.start([DUE]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("reads again when the answer has waited too long", async () => {
    const { ahead, ask } = setUp();
    ahead.start([DUE, "/api/learn/state"]);
    vi.advanceTimersByTime(FRESH_MS);
    expect(await ask(DUE)).toBe("1");
    vi.advanceTimersByTime(1);
    expect(await ask("/api/learn/state")).toBe("3");
  });

  it("tells the screen when the read failed", async () => {
    const { send, ahead } = setUp();
    send.mockRejectedValueOnce(new Error("offline"));
    ahead.start([DUE]);
    await expect(ahead.fetch(DUE)).rejects.toThrow("offline");
  });
});
