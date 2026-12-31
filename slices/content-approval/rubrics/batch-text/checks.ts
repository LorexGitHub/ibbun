import { BLIND_SPOTS, checkBatchText as checkText, type Authoring, type Failure } from "@ibbun/content-graph/authoring";
import type { Nlp } from "@ibbun/nlp";
import type { Progress } from "@ibbun/progress";
import { tokenise } from "../../src/passages.ts";
import type { BatchTextDraft } from "./draft.ts";

export const checkBatchText = async (a: Authoring, nlp: Nlp, progress: Progress, draft: BatchTextDraft, versions: Map<string, number>): Promise<Failure[]> => {
  const sentences = await tokenise(a, nlp, draft.lines, versions);
  const known = new Set<string>(await progress.known(draft.learnerId));
  const unchecked = draft.unruled
    .filter((point) => !known.has(point.id))
    .map((point) => ({ check: "batch-item", message: `The batch grammar point ${point.title || point.id} has no Matcher Rule, so its use cannot be checked.` }));
  const { story } = draft.record;
  const storyWords = story && { themeWords: story.themeWords, names: story.names };
  return [...unchecked, ...checkText({ sentences, level: draft.level, batch: draft.batch, earlier: draft.earlier, known, length: draft.length, blindSpots: BLIND_SPOTS, ...storyWords })];
};
