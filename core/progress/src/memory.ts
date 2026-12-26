import type { Memory } from "@ibbun/shared";
import { createFakeClearedLevels } from "./fake-cleared-levels.ts";
import { createFakeComprehensionMarks } from "./fake-comprehension-marks.ts";
import { createFakeLearnBatches } from "./fake-learn-batches.ts";
import { createFakeLookups } from "./fake-lookups.ts";
import { createFakeProgress } from "./fake-progress.ts";
import { createFakeTexts } from "./fake-texts.ts";

export const progressIn = (memory: Memory) => memory.hold("progress", () => createFakeProgress());
export const textsIn = (memory: Memory) => memory.hold("progress.texts", createFakeTexts);
export const lookupsIn = (memory: Memory) => memory.hold("progress.lookups", createFakeLookups);
export const comprehensionMarksIn = (memory: Memory) => memory.hold("progress.comprehension-marks", createFakeComprehensionMarks);
export const learnBatchesIn = (memory: Memory) => memory.hold("progress.learn-batches", createFakeLearnBatches);
export const clearedLevelsIn = (memory: Memory) => memory.hold("progress.cleared-levels", createFakeClearedLevels);
