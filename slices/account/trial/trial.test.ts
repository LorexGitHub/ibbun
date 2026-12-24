import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import { learningPathIn } from "@ibbun/learning-path/memory";
import slice from "../register.ts";

const LEARNER = "00000001-0000-7000-8000-000000000001" as never;

const setUp = async () => {
  const memory = createMemory();
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => ({ learnerId: LEARNER, role: "learner" }) } });
  return { memory, api };
};

const send = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("the account slice in a trial", () => {
  it("changes the Active Levels Learn takes its Grammar Points from", async () => {
    const { memory, api } = await setUp();
    expect(await (await api.request("/active-levels")).json()).toEqual({ levels: ["N5"] });
    expect(await (await api.request("/active-levels", send("PUT", { levels: ["N4"] }))).json()).toEqual({ levels: ["N4"] });
    expect(await learningPathIn(memory).activeLevels(LEARNER)).toEqual(["N4"]);
  });
});
