import type { Memory } from "@ibbun/shared";
import { createFakeContentGraph } from "./fake.ts";
import type { ContentGraph } from "./read.ts";
import { trialContent } from "./trial/index.ts";

const contentIn = (memory: Memory) => memory.hold("content-graph.content", trialContent);

export const contentGraphIn = (memory: Memory): ContentGraph => memory.hold("content-graph", () => createFakeContentGraph(contentIn(memory).graph));

export const nextPassageIn = (memory: Memory): string => {
  const { passageIds } = contentIn(memory);
  const taken = memory.hold("content-graph.taken", () => ({ count: 0 }));
  return passageIds[taken.count++ % passageIds.length]!;
};
