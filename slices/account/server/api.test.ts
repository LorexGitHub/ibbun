import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSessionResolver } from "@ibbun/auth";
import { createFakeContentGraph, n5Fixture } from "@ibbun/content-graph/testing";
import { createFakeLearningPath } from "@ibbun/learning-path/testing";
import { createFakeProgress } from "@ibbun/progress/testing";
import { LearnerId } from "@ibbun/shared";
import { createAccountApi } from "./api.ts";

const learnerId = LearnerId.parse("00000000-0000-4000-8000-0000000000a1");

let sessions: ReturnType<typeof createFakeSessionResolver>;
let headers: Headers;
let app: ReturnType<typeof createAccountApi>;

beforeEach(() => {
  sessions = createFakeSessionResolver();
  headers = sessions.signIn({ learnerId, role: "learner" });
  const contentGraph = createFakeContentGraph(n5Fixture().graph);
  app = createAccountApi({ sessions, learningPath: createFakeLearningPath({ contentGraph, progress: createFakeProgress() }) });
});

const get = (as: Headers | null = headers) => app.request("/active-levels", { headers: as ?? undefined });
const put = (body: unknown, as: Headers | null = headers) =>
  app.request("/active-levels", {
    method: "PUT",
    headers: new Headers({ ...Object.fromEntries(as ?? []), "content-type": "application/json" }),
    body: JSON.stringify(body),
  });

describe("Active Levels", () => {
  it("refuses a visitor", async () => {
    expect((await get(null)).status).toBe(401);
    expect((await put({ levels: ["N4"] }, null)).status).toBe(401);
  });

  it("starts a new Learner on N5", async () => {
    expect(await (await get()).json()).toEqual({ levels: ["N5"] });
  });

  it("saves the chosen levels in order, easiest first, and reads them back", async () => {
    const saved = await put({ levels: ["N3", "unlevelled", "N4", "N3"] });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ levels: ["N4", "N3", "unlevelled"] });
    expect(await (await get()).json()).toEqual({ levels: ["N4", "N3", "unlevelled"] });
  });

  it("refuses a level that does not exist and keeps what was saved", async () => {
    await put({ levels: ["N2"] });
    expect((await put({ levels: ["N9"] })).status).toBe(400);
    expect((await put("N2")).status).toBe(400);
    expect(await (await get()).json()).toEqual({ levels: ["N2"] });
  });
});
