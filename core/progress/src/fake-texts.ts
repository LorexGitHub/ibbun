import { randomUUID } from "node:crypto";
import { createTextsOver, type BatchText, type Text, type Texts } from "./texts.ts";

export const createFakeTexts = (): Texts => {
  const all: Text[] = [];
  const reads = new Map<string, { learnerId: string; at: string }>();
  return createTextsOver(
    {
      async append(text) {
        all.push(structuredClone(text));
      },
      async read(learnerId, kind) {
        const mine = all.filter((t) => t.learnerId === learnerId && t.kind === kind);
        return structuredClone(mine.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)));
      },
      async markRead(learnerId, textId, at) {
        if (!reads.has(textId)) reads.set(textId, { learnerId, at: at.toISOString() });
      },
      async setConfidenceOnce(textId, confidence) {
        const text = all.find((t): t is BatchText => t.kind === "batch" && t.id === textId);
        if (text === undefined || text.confidence !== null) return false;
        text.confidence = confidence;
        return true;
      },
      async batchSince(since) {
        const batch = all.filter((t): t is BatchText => t.kind === "batch" && Date.parse(t.at) >= since.getTime());
        return structuredClone(batch.sort((x, y) => Date.parse(x.at) - Date.parse(y.at)));
      },
      async reads(learnerId) {
        return new Map([...reads].filter(([, r]) => r.learnerId === learnerId).map(([id, r]) => [id, r.at]));
      },
    },
    randomUUID,
  );
};
