import { randomUUID } from "node:crypto";
import { createComprehensionMarksOver, type ComprehensionMark, type ComprehensionMarks } from "./comprehension-marks.ts";

export const createFakeComprehensionMarks = (): ComprehensionMarks => {
  const all: ComprehensionMark[] = [];
  return createComprehensionMarksOver(
    {
      async append(mark) {
        all.push(structuredClone(mark));
      },
      async read(learnerId, batchTextId) {
        const mine = all.filter((m) => m.learnerId === learnerId && m.batchTextId === batchTextId);
        return structuredClone(mine.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)));
      },
    },
    randomUUID,
  );
};
