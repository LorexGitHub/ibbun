import { createMemory } from "@ibbun/shared";
import { describe, expect, it } from "vitest";
import slice from "../register.ts";

const setUp = async () => {
  const memory = createMemory();
  const { api } = await slice.trial!({ memory, sessions: { resolve: async () => null } });
  return { api };
};

describe("the credits slice in a trial", () => {
  it("answers the Credits page, naming each source as not yet imported", async () => {
    const { api } = await setUp();
    const { credits } = await (await api.request("/")).json();
    expect(credits.map((c: { name: string }) => c.name)).toContain("JMdict");
    expect(credits.every((c: { appliedAt: string | null }) => c.appliedAt === null)).toBe(true);
  });
});
