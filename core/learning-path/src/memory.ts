import { contentGraphIn } from "@ibbun/content-graph/memory";
import { progressIn } from "@ibbun/progress/memory";
import type { Memory } from "@ibbun/shared";
import { createFakeLearningPath } from "./fake-learning-path.ts";

export const learningPathIn = (memory: Memory) =>
  memory.hold("learning-path", () => createFakeLearningPath({ contentGraph: contentGraphIn(memory), progress: progressIn(memory) }));
