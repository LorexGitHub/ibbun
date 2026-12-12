import type { Review } from "@ibbun/progress";
import type { StudyItemId } from "@ibbun/shared";

export const GHOST_AFTER_MS = 60 * 60_000;
export const GHOST_UNTIL_MS = 48 * 60 * 60_000;

export type Ghost = { studyItemId: StudyItemId; exampleId: string };

const unansweredMisses = (log: Review[]): Review[] => {
  const latest = new Map<StudyItemId, { miss: Review | null; ghosted: boolean }>();
  for (const review of log) {
    const state = latest.get(review.studyItemId) ?? { miss: null, ghosted: false };
    if (review.kind === "srs") Object.assign(state, { miss: review.passed || !review.exampleId ? null : review, ghosted: false });
    if (review.kind === "ghost") state.ghosted = true;
    latest.set(review.studyItemId, state);
  }
  return [...latest.values()].flatMap(({ miss, ghosted }) => (miss && !ghosted ? [miss] : []));
};

export const ghostsOf = (log: Review[], now: Date): Ghost[] =>
  unansweredMisses(log)
    .filter((miss) => {
      const age = now.getTime() - Date.parse(miss.at);
      return age >= GHOST_AFTER_MS && age <= GHOST_UNTIL_MS;
    })
    .map((miss) => ({ studyItemId: miss.studyItemId, exampleId: miss.exampleId! }));
