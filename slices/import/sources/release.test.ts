import { describe, expect, it } from "vitest";
import { patient } from "./release.ts";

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
});
