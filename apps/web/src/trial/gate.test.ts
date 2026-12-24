import { describe, expect, it, vi } from "vitest";
import { createGate } from "./gate.ts";

const ORIGIN = "https://ibbun.example";
const setUp = () => {
  const send = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("server"));
  const gate = createGate(send, ORIGIN);
  const ask = async (url: string, init?: RequestInit) => (await gate.fetch(url, init)).text();
  return { send, gate, ask };
};

describe("the gate in front of the server", () => {
  it("lets every request through untouched until a trial opens", async () => {
    const { send, ask } = setUp();
    const init = { method: "POST", body: "{}" };
    expect(await ask(`${ORIGIN}/api/learn/complete`, init)).toBe("server");
    expect(send).toHaveBeenCalledWith(`${ORIGIN}/api/learn/complete`, init);
  });

  it("answers every API call in the page during a trial, so none reaches the server", async () => {
    const { send, gate, ask } = setUp();
    gate.open(async (request) => new Response(`${request.method} ${await request.text()}`));
    expect(await ask(`${ORIGIN}/api/learn/complete`, { method: "POST", body: "{}" })).toBe("POST {}");
    expect(await ask(`${ORIGIN}/api/unknown`)).toBe("GET ");
    expect(send).not.toHaveBeenCalled();
  });

  it("still loads files and other sites during a trial", async () => {
    const { gate, ask } = setUp();
    gate.open(async () => new Response("page"));
    expect(await ask(`${ORIGIN}/assets/a.js`)).toBe("server");
    expect(await ask("https://other.example/api/x")).toBe("server");
  });
});
