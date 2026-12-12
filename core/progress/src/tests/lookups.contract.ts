import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseStrict } from "../parse.ts";
import { LearnerId } from "@ibbun/shared";
import type { Lookups, NewLookup } from "../lookups.ts";

const learner = () => parseStrict(LearnerId, randomUUID(), "id");
const T0 = Date.parse("2026-11-01T00:00:00.000Z");
const hour = (n: number) => new Date(T0 + n * 3_600_000).toISOString();

const lookup = (learnerId: LearnerId, at: string, kind: NewLookup["kind"] = "word"): NewLookup => ({
  learnerId,
  kind,
  targetId: randomUUID(),
  passageId: randomUUID(),
  at,
});

export const lookupsContract = (make: () => Promise<Lookups>) => {
  describe("Lookups", () => {
    it("records a Word and a Grammar Point opened in a text and reads them back oldest first, for that Learner only", async () => {
      const lookups = await make();
      const l = learner();
      const second = await lookups.record(lookup(l, hour(5), "grammar_point"));
      const first = await lookups.record(lookup(l, "2026-11-01T09:00:00+09:00"));
      await lookups.record(lookup(learner(), hour(1)));
      expect(first.at).toBe(hour(0));
      expect(first.id).not.toBe(second.id);
      expect(await lookups.list(l)).toEqual([first, second]);
      expect(await lookups.list(learner())).toEqual([]);
    });

    it("keeps every opening, since a Word opened twice was looked up twice", async () => {
      const lookups = await make();
      const l = learner();
      const same = lookup(l, hour(0));
      await lookups.record(same);
      await lookups.record({ ...same, at: hour(1) });
      expect(await lookups.list(l)).toHaveLength(2);
    });

    it("refuses a Lookup that does not parse", async () => {
      const lookups = await make();
      const l = learner();
      await expect(lookups.record({ ...lookup(l, hour(0)), kind: "kanji" as never })).rejects.toThrow();
      await expect(lookups.record({ ...lookup(l, hour(0)), targetId: "nope" })).rejects.toThrow();
      expect(await lookups.list(l)).toEqual([]);
    });
  });

  describe("rejected Lookups", () => {
    const rejects = async (change: Record<string, unknown>) => {
      const lookups = await make();
      const l = learner();
      await expect(lookups.record({ ...lookup(l, hour(0)), ...change } as never)).rejects.toThrow();
      expect(await lookups.list(l)).toEqual([]);
    };

    it("rejects an unknown key", () => rejects({ extra: 1 }));
    it("rejects a passage id that is not a UUID", () => rejects({ passageId: "nope" }));
    it("rejects a timestamp with no offset", () => rejects({ at: "2026-11-01T00:00:00" }));
    it("rejects a missing target", () => rejects({ targetId: undefined }));
  });
};
