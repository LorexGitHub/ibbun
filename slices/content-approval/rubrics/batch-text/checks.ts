import { BLIND_SPOTS, checkBatchText as checkText, type Authoring, type Failure } from "@ibbun/content-graph/authoring";
import type { Nlp } from "@ibbun/nlp";
import type { Progress } from "@ibbun/progress";
import { tokenise } from "../../src/passages.ts";
import type { BatchTextDraft } from "./draft.ts";

export const checkBatchText = async (a: Authoring, nlp: Nlp, progress: Progress, draft: BatchTextDraft): Promise<Failure[]> => {
  const sentences = await tokenise(a, nlp, draft.lines);
  const known = new Set<string>(await progress.known(draft.learnerId));
  return checkText({ sentences, level: draft.level, batch: draft.batch, earlier: draft.earlier, known, length: draft.length, blindSpots: BLIND_SPOTS });
};
