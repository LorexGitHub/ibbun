import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LearnerId, StudyItemId } from "@ibbun/shared";
import { useProgressDb } from "./tests/db.testing.ts";
import { comprehensionMarksContract } from "./tests/comprehension-marks.contract.ts";
import { createComprehensionMarks } from "./comprehension-marks-postgres.ts";
import { createFakeComprehensionMarks } from "./fake-comprehension-marks.ts";
import { createProgress } from "./progress-postgres.ts";
import { parseStrict } from "./parse.ts";

describe("Comprehension Marks, real", () => {
  const pg = useProgressDb();
  comprehensionMarksContract(async () => createComprehensionMarks(pg.db));

  it("never changes Mastery or the schedule", async () => {
    const progress = createProgress(pg.db);
    const learnerId = parseStrict(LearnerId, randomUUID(), "id");
    const studyItemId = parseStrict(StudyItemId, randomUUID(), "id");
    await progress.record({ learnerId, studyItemId, kind: "learn", passed: true, at: "2026-11-01T00:00:00Z" });
    const before = await progress.item(learnerId, studyItemId);
    const marks = createComprehensionMarks(pg.db);
    for (const mark of ["not_understood", "understood"] as const)
      await marks.record({ learnerId, batchTextId: randomUUID(), grammarPointId: studyItemId, occurrence: 0, mark, at: "2026-11-01T01:00:00Z" });
    expect(await progress.item(learnerId, studyItemId)).toEqual(before);
    expect(await progress.log(learnerId)).toHaveLength(1);
  });
});

describe("Comprehension Marks, fake", () => {
  comprehensionMarksContract(async () => createFakeComprehensionMarks());
});
