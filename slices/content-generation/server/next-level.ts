import type { Authoring } from "@ibbun/content-graph/authoring";
import { currentLevel } from "@ibbun/content-graph/levels";
import type { JlptLevel } from "@ibbun/shared";

/** N5 first: every level finishes before the next one starts (ADR 0022). */
const ORDER: readonly JlptLevel[] = ["N5", "N4", "N3", "N2", "N1"];
const live = { retired: false } as const;

/** A Grammar Point is studyable once it is approved and has an approved Example and an approved Japanese Explanation. */
const studyable = async (auth: Authoring, id: string, approval: string) =>
  approval === "approved" &&
  (await auth.rows("example", { studyItemId: id, approval: "approved", ...live })).length > 0 &&
  (await auth.rows("japaneseExplanation", { grammarPointId: id, approval: "approved", ...live })).length > 0;

/** The first level that still has a Grammar Point that is not studyable, or null when every level is done. */
export const nextLevel = async (auth: Authoring): Promise<JlptLevel | null> => {
  const unfinished = new Set<JlptLevel>();
  for (const { id, approval } of await auth.rows("studyItem", { type: "grammar_point", ...live })) {
    if (approval === "rejected") continue;
    const candidates = (await auth.rows("levelCandidate", { studyItemId: id, ...live })).filter((c) => c.approval !== "rejected");
    const level = currentLevel(candidates.map((c) => ({ ...c, approval: "approved" })));
    if (level && !(await studyable(auth, id, approval))) unfinished.add(level);
  }
  const [first = null] = ORDER.filter((level) => unfinished.has(level));
  return first;
};
