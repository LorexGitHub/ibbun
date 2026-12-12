import { ReceiveMessageCommand, type SQSClient } from "@aws-sdk/client-sqs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSqsJobs } from "./index.ts";

afterEach(() => vi.restoreAllMocks());

const stubQueue = (messages: object[]) => {
  let first = true;
  const send = async (command: unknown, options?: { abortSignal?: AbortSignal }) => {
    if (!(command instanceof ReceiveMessageCommand)) return {};
    if (first) {
      first = false;
      return { Messages: messages };
    }
    return new Promise((_, reject) => options?.abortSignal?.addEventListener("abort", () => reject(new Error("aborted"))));
  };
  return { send } as unknown as SQSClient;
};

const receiveFailures = async (messages: object[]) => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const jobs = createSqsJobs({ client: stubQueue(messages), queueUrl: "http://queue/q", waitSeconds: 0 });
  await jobs.work([]);
  await new Promise((resolve) => setTimeout(resolve, 20));
  await jobs.stop();
  return errors.mock.calls.map((call) => String(call[1]));
};

describe("a message the queue returns", () => {
  it.each([
    ["no id", { Body: "{}", ReceiptHandle: "r" }],
    ["an empty id", { MessageId: "", Body: "{}", ReceiptHandle: "r" }],
    ["no body", { MessageId: "m", ReceiptHandle: "r" }],
    ["no receipt handle", { MessageId: "m", Body: "{}" }],
    ["an empty receipt handle", { MessageId: "m", Body: "{}", ReceiptHandle: "" }],
  ])("is refused with %s", async (_, message) => {
    expect((await receiveFailures([message])).join("\n")).toContain("without an id, body or receipt handle");
  });

  it("may have an empty body, which is the handler's to refuse", async () => {
    expect((await receiveFailures([{ MessageId: "m", Body: "", ReceiptHandle: "r" }])).join("\n")).not.toContain("without an id");
  });
});

describe("the long-poll wait", () => {
  const make = (waitSeconds: number) => createSqsJobs({ client: stubQueue([]), queueUrl: "http://queue/q", waitSeconds });

  it.each([0, 1, 20])("accepts %s seconds", (seconds) => {
    expect(() => make(seconds)).not.toThrow();
  });

  it.each([-1, 21, 1.5, Number.NaN])("refuses %s seconds", (seconds) => {
    expect(() => make(seconds)).toThrow("waitSeconds");
  });
});
