import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseStrict } from "../parse.ts";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import type { ComprehensionMarks, NewComprehensionMark } from "../comprehension-marks.ts";

const learner = () => parseStrict(LearnerId, randomUUID(), "id");
const grammarPoint = () => parseStrict(StudyItemId, randomUUID(), "id");
const T0 = Date.parse("2026-11-01T00:00:00.000Z");
const hour = (n: number) => new Date(T0 + n * 3_600_000).toISOString();

const mark = (learnerId: LearnerId, batchTextId: string, change: Partial<NewComprehensionMark> = {}): NewComprehensionMark => ({
  learnerId,
  batchTextId,
  grammarPointId: grammarPoint(),
  occurrence: 0,
  mark: "understood",
  at: hour(0),
  ...change,
});

export const comprehensionMarksContract = (make: () => Promise<ComprehensionMarks>) => {
  describe("Comprehension Marks", () => {
    it("reads back the marks of one text, for that Learner only", async () => {
      const marks = await make();
      const [l, text] = [learner(), randomUUID()];
      const first = await marks.record(mark(l, text, { at: "2026-11-01T09:00:00+09:00" }));
      const second = await marks.record(mark(l, text, { at: hour(1), mark: "not_understood" }));
      await marks.record(mark(l, randomUUID()));
      await marks.record(mark(learner(), text));
      expect(first.at).toBe(hour(0));
      expect(await marks.forText(l, text)).toEqual([first, second]);
    });

    it("keeps only the latest mark per occurrence of a Grammar Point", async () => {
      const marks = await make();
      const [l, text, gp] = [learner(), randomUUID(), grammarPoint()];
      const latest = await marks.record(mark(l, text, { grammarPointId: gp, at: hour(2), mark: "not_understood" }));
      await marks.record(mark(l, text, { grammarPointId: gp, at: hour(0) }));
      const other = await marks.record(mark(l, text, { grammarPointId: gp, occurrence: 1, at: hour(1) }));
      expect(await marks.forText(l, text)).toEqual([latest, other]);
    });
  });

  describe("rejected Comprehension Marks", () => {
    const rejects = async (change: Record<string, unknown>) => {
      const marks = await make();
      const [l, text] = [learner(), randomUUID()];
      await expect(marks.record({ ...mark(l, text), ...change } as never)).rejects.toThrow();
      expect(await marks.forText(l, text)).toEqual([]);
    };

    it("rejects an unknown key", () => rejects({ extra: 1 }));
    it("rejects a mark that is not offered", () => rejects({ mark: "maybe" }));
    it("rejects a negative occurrence", () => rejects({ occurrence: -1 }));
    it("rejects an occurrence over the bound", () => rejects({ occurrence: 10_001 }));
    it("rejects a fractional occurrence", () => rejects({ occurrence: 0.5 }));
    it("rejects a Grammar Point id that is not a UUID", () => rejects({ grammarPointId: "nope" }));
    it("rejects a timestamp with no offset", () => rejects({ at: "2026-11-01T00:00:00" }));

    it("rejects a text id that is not a UUID on read", async () => {
      const marks = await make();
      await expect(marks.forText(learner(), "nope")).rejects.toThrow();
    });
  });
};
