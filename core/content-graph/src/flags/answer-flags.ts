import type { Clock, QueueEntry } from "../authoring/authoring.ts";
import { rules, systemClock } from "../authoring/authoring.ts";
import { AnswerFlag, parseInput } from "../input.ts";
import type { Store } from "../authoring/store.ts";

export type NewAnswerFlag = { exampleId: string; reviewId: string; facet: string; input: string };

export type AnswerFlags = {
  flag(flag: NewAnswerFlag): Promise<void>;
};

const isFlagOf = ({ reviewId, facet }: NewAnswerFlag) => (entry: QueueEntry) => {
  const detail = entry.detail as Partial<NewAnswerFlag> | null;
  return detail?.reviewId === reviewId && detail.facet === facet;
};

export const answerFlags = (s: Store, clock: Clock = systemClock): AnswerFlags => ({
  flag: async (input) => {
    const flag = parseInput(AnswerFlag, input, "answer flag");
    return await s.atomically(async (tx) => {
      const asked = await tx.rows("queueEntry", { reason: "answer flag", recordId: flag.exampleId });
      if (asked.some(isFlagOf(flag))) return;
      const { exampleId, ...detail } = flag;
      await rules(tx, clock).enqueue({ reason: "answer flag", recordId: exampleId, detail });
    });
  },
});
