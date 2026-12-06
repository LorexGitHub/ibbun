import type { Authoring } from "@ibbun/content-graph/authoring";
import { currentLevel } from "@ibbun/content-graph/levels";
import type { JlptLevel } from "@ibbun/shared";

/** The Grammar Point a kind writes for, as the prompt describes it. */
export type Subject = {
  level: JlptLevel;
  /** What the prompt says about it. */
  facts: string[];
  /** Every record the facts came from. */
  recordIds: string[];
};

const approved = { approval: "approved", retired: false } as const;

/** The approved Grammar Point behind a Study Item id, or null if it is gone, not approved, or not a Grammar Point. */
export const subjectOf = async (auth: Authoring, studyItemId: string): Promise<Subject | null> => {
  const [item] = await auth.rows("studyItem", { id: studyItemId, type: "grammar_point", ...approved });
  const [point] = item ? await auth.rows("grammarPoint", { studyItemId }) : [];
  if (!point) return null;
  // An unlevelled Grammar Point is written for the whole range of levels (the automatic checks allow it at N1).
  const current = currentLevel(await auth.rows("levelCandidate", { studyItemId }));
  const level = current === null ? "N1" : current;
  return {
    level,
    facts: [
      `Grammar Point: ${point.title}`,
      `Forms: ${point.forms.map((f) => `${f.text} (${f.register})`).join("、")}`,
      `Formation: ${point.formation.join("; ")}`,
      `Meaning: ${point.meaning}`,
      ...(point.notes ? [`Notes: ${point.notes}`] : []),
    ],
    recordIds: [studyItemId],
  };
};
