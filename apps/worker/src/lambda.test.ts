import { afterEach, describe, expect, it, vi } from "vitest";

const load = async (databaseUrl: string | undefined) => {
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", databaseUrl);
  return (await import("./lambda.ts")).handler;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("worker Lambda handler", { timeout: 60_000 }, () => {
  it("refuses to start without DATABASE_URL", async () => {
    await expect(load(undefined)).rejects.toThrow("invalid worker environment");
  });

  it("runs the slices' handlers: a batch-text.generate record reaches its handler, which rejects a bad payload", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = await load("postgres://nobody@127.0.0.1:1/none");
    const body = JSON.stringify({ name: "batch-text.generate", payload: { learnerId: "not-a-learner" } });
    expect(await handler({ Records: [{ messageId: "m1", body }] })).toEqual({ batchItemFailures: [{ itemIdentifier: "m1" }] });
    expect(String(errors.mock.calls[0]?.[1])).not.toContain("no handler");
  });

  it("reports a job no slice handles as failed, so SQS retries it and then dead-letters it", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = await load("postgres://nobody@127.0.0.1:1/none");
    const body = JSON.stringify({ name: "nobody.handles-this", payload: {} });
    expect(await handler({ Records: [{ messageId: "m2", body }] })).toEqual({ batchItemFailures: [{ itemIdentifier: "m2" }] });
    expect(String(errors.mock.calls[0]?.[1])).toContain("no handler for job nobody.handles-this");
  });

  it("reports a malformed record as a batch item failure and still runs the valid ones", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = await load("postgres://nobody@127.0.0.1:1/none");
    const good = JSON.stringify({ name: "nobody.handles-this", payload: {} });
    const result = await handler({ Records: [{ messageId: "bad", body: "{nope" }, { messageId: "ok", body: good }] });
    expect(result.batchItemFailures.map((f: { itemIdentifier: string }) => f.itemIdentifier).sort()).toEqual(["bad", "ok"]);
    expect(errors.mock.calls.some((call) => String(call[0]).includes("record bad rejected"))).toBe(true);
  });

  it("reports only the malformed records when none is valid", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = await load("postgres://nobody@127.0.0.1:1/none");
    expect(await handler({ Records: [{ messageId: "bad", body: "{nope" }] })).toEqual({ batchItemFailures: [{ itemIdentifier: "bad" }] });
    expect(errors).toHaveBeenCalled();
  });

  it("rejects an event that is not an SQS event", async () => {
    const handler = await load("postgres://nobody@127.0.0.1:1/none");
    await expect(handler({ Records: "x" })).rejects.toThrow("invalid SQS event");
  });

  it("answers only the story jobs on the showcase, and starts there without the login secret", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SHOWCASE", "1");
    vi.stubEnv("AUTH_SECRET", undefined);
    const handler = await load("postgres://nobody@127.0.0.1:1/none");
    const reasonFor = async (name: string) => {
      errors.mockClear();
      await handler({ Records: [{ messageId: name, body: JSON.stringify({ name, payload: { bad: true } }) }] });
      return String(errors.mock.calls[0]?.[1]);
    };
    for (const name of ["batch-text.generate", "content.generate", "content.review"]) expect(await reasonFor(name)).toContain(`payload for ${name}`);
    expect(await reasonFor("import.staleness")).toContain("no handler");
    expect(await reasonFor("import.grammar-seed")).toContain("no handler");
  });

  it("refuses to start with a DATABASE_URL that is not postgres", async () => {
    await expect(load("mysql://x/y")).rejects.toThrow("invalid worker environment");
  });

  it("reads its secrets from SSM at cold start, into the environment the slices read", async () => {
    vi.doMock("@aws-sdk/client-ssm", () => ({
      GetParametersByPathCommand: class {
        constructor(readonly input: { Path: string }) {}
      },
      SSMClient: class {
        send = async ({ input }: { input: { Path: string } }) => ({ Parameters: [{ Name: `${input.Path}/ANTHROPIC_API_KEY`, Value: "sk-from-ssm" }] });
      },
    }));
    vi.stubEnv("SSM_PARAMETER_PATH", "/ibbun/test");
    vi.stubEnv("ANTHROPIC_API_KEY", "stale");
    await load("postgres://nobody@127.0.0.1:1/none");
    expect(process.env.ANTHROPIC_API_KEY).toBe("sk-from-ssm");
    vi.doUnmock("@aws-sdk/client-ssm");
  });
});
