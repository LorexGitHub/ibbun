import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import { createFakeAuthoring, emptyGraph } from "@ibbun/content-graph/testing";
import { connectMatcherRuns } from "./connect.ts";

const content = { authoring: createFakeAuthoring(emptyGraph()) };

describe("connectMatcherRuns", () => {
  it("wires the content and the queue without connecting to either", () => {
    expect(Object.keys(connectMatcherRuns(content, {})).sort()).toEqual(["authoring", "jobs"]);
  });

  it("reaches the queue only when a job is enqueued", async () => {
    const { jobs } = connectMatcherRuns(content, {});
    await expect(jobs.enqueue(ContentGenerate, { requestId: randomUUID() })).rejects.toThrow("JOBS_QUEUE_URL is not set");
  });
});
