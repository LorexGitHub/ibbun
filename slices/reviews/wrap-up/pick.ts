import type { Example } from "@ibbun/content-graph";

export const pickDifferent = (examples: Example[], asked: string[]): Example | undefined =>
  examples.find((e) => !asked.includes(e.id)) ?? examples.find((e) => e.id !== asked.at(-1)) ?? examples[0];
