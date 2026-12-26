import { describe, expect, it } from "vitest";
import { patient } from "./release.ts";

const waiting = () => {
  const waits: number[] = [];
  return { waits, wait: async (ms: number) => void waits.push(ms) };
};

const limited = (...retryAfter: (string | null)[]) => {
  let calls = 0;
  const fetchImpl = (async () => {
    const after = retryAfter[calls++];
    if (after === undefined) return new Response("");
    return new Response("", { status: 429, headers: after === null ? {} : { "retry-after": after } });
  }) as typeof fetch;
  return { fetchImpl, calls: () => calls };
};

const answering = (...statuses: number[]) => {
  const calls: number[] = [];
  const fetchImpl = (async () => {
    const status = statuses[calls.length]!;
    calls.push(status);
    return new Response("", { status });
  }) as typeof fetch;
  return { fetchImpl, calls };
};

describe("patient", () => {
  it("asks again after a 500, and answers the next success", async () => {
    const { fetchImpl, calls } = answering(500, 200);
    expect((await patient(fetchImpl)("https://x.test")).status).toBe(200);
    expect(calls).toEqual([500, 200]);
  });

  it("answers a 499 at once", async () => {
    const { fetchImpl, calls } = answering(499, 200);
    expect((await patient(fetchImpl)("https://x.test")).status).toBe(499);
    expect(calls).toEqual([499]);
  });

  it("gives up after three tries, answering the last error", async () => {
    const { fetchImpl, calls } = answering(500, 502, 503, 200);
    expect((await patient(fetchImpl)("https://x.test")).status).toBe(503);
    expect(calls).toEqual([500, 502, 503]);
  });

  it("asks again when the request fails, and throws the third failure", async () => {
    let tries = 0;
    const failing = (async () => {
      tries++;
      throw new Error(`down ${tries}`);
    }) as typeof fetch;
    await expect(patient(failing)("https://x.test")).rejects.toThrow("down 3");
  });

  it("does not wait before asking again after a 500", async () => {
    const { waits, wait } = waiting();
    await patient(answering(500, 200).fetchImpl, wait)("https://x.test");
    expect(waits).toEqual([]);
  });

  it("waits one minute, then two, after a 429 that names no time", async () => {
    const { waits, wait } = waiting();
    expect((await patient(limited(null, null).fetchImpl, wait)("https://x.test")).status).toBe(200);
    expect(waits).toEqual([60_000, 120_000]);
  });

  it("waits as long as a 429 asks, up to two minutes", async () => {
    const { waits, wait } = waiting();
    expect((await patient(limited("7", "120").fetchImpl, wait)("https://x.test")).status).toBe(200);
    expect(waits).toEqual([7_000, 120_000]);
  });

  it("answers a 429 at once when it asks for more than two minutes", async () => {
    const { waits, wait } = waiting();
    const { fetchImpl, calls } = limited("121");
    expect((await patient(fetchImpl, wait)("https://x.test")).status).toBe(429);
    expect([calls(), waits]).toEqual([1, []]);
  });

  it("waits its own time when a 429 names a date", async () => {
    const { waits, wait } = waiting();
    await patient(limited("Sat, 26 Dec 2026 15:11:04 GMT").fetchImpl, wait)("https://x.test");
    expect(waits).toEqual([60_000]);
  });

  it("answers the third 429 without waiting again", async () => {
    const { waits, wait } = waiting();
    const { fetchImpl, calls } = limited("1", "1", "1", "1");
    expect((await patient(fetchImpl, wait)("https://x.test")).status).toBe(429);
    expect([calls(), waits]).toEqual([3, [1_000, 1_000]]);
  });
});
