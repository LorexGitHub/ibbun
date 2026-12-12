import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSqsEvent } from "./sqs-event.ts";

const body = JSON.stringify({ name: "a.job", payload: { n: 1 } });
const record = { messageId: "m1", body };

afterEach(() => vi.restoreAllMocks());

describe("parseSqsEvent", () => {
  it("accepts records with the fields AWS sends", () => {
    const full = { ...record, receiptHandle: "r", attributes: { SentTimestamp: "1" }, messageAttributes: {}, md5OfBody: "x", eventSource: "aws:sqs", eventSourceARN: "arn", awsRegion: "eu-north-1" };
    expect(parseSqsEvent({ Records: [full] })).toEqual({ valid: [record], rejected: [] });
  });

  it.each([
    ["no event", undefined],
    ["a non-object event", "x"],
    ["an event without Records", {}],
    ["an event with an unknown key", { Records: [record], extra: 1 }],
    ["empty Records", { Records: [] }],
    ["more than 10 Records", { Records: Array.from({ length: 11 }, () => record) }],
    ["a record without a messageId", { Records: [{ body }] }],
  ])("throws for %s", (_name, event) => {
    expect(() => parseSqsEvent(event)).toThrow("invalid SQS event");
  });

  it.each([
    ["an unknown record key", { ...record, extra: 1 }],
    ["an empty body", { ...record, body: "" }],
    ["an oversized body", { ...record, body: "x".repeat(262_145) }],
    ["a body that is not JSON", { ...record, body: "{nope" }],
    ["a body with an unknown key", { ...record, body: JSON.stringify({ name: "a", payload: 1, extra: 1 }) }],
    ["a body with an empty job name", { ...record, body: JSON.stringify({ name: "", payload: 1 }) }],
    ["a body that is not an object", { ...record, body: "[]" }],
  ])("reports a record with %s as failed, not skipped", (_name, bad) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(parseSqsEvent({ Records: [bad, { messageId: "m2", body }] })).toEqual({ valid: [{ messageId: "m2", body }], rejected: ["m1"] });
  });
});
