import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineJob, handler } from "./index.ts";
import { decodeBody, MAX_BODY_BYTES, messageBody } from "./records.ts";

const Echo = defineJob("test.echo", z.string());
const overhead = Buffer.byteLength(JSON.stringify({ name: Echo.name, payload: "" }));
const payloadOfBytes = (bytes: number) => "x".repeat(bytes - overhead);

describe("the message size limit", () => {
  it("lets a message be exactly the limit and refuses one byte more, when encoding", () => {
    expect(Buffer.byteLength(messageBody(Echo, payloadOfBytes(MAX_BODY_BYTES)))).toBe(MAX_BODY_BYTES);
    expect(() => messageBody(Echo, payloadOfBytes(MAX_BODY_BYTES + 1))).toThrow(/over/);
  });

  it("lets a message be exactly the limit and refuses one byte more, when decoding", () => {
    const handlers = new Map([[Echo.name, handler(Echo, async () => {})]]);
    const body = (bytes: number) => JSON.stringify({ name: Echo.name, payload: payloadOfBytes(bytes) });
    expect(decodeBody(handlers, body(MAX_BODY_BYTES)).payload).toHaveLength(MAX_BODY_BYTES - overhead);
    expect(() => decodeBody(handlers, body(MAX_BODY_BYTES + 1))).toThrow(/over/);
  });
});
