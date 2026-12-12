import type { Authoring } from "@ibbun/content-graph/authoring";
import { currentLevel } from "@ibbun/content-graph/levels";
import type { JlptLevel } from "@ibbun/shared";

export type Subject = {
  level: JlptLevel;
  facts: string[];
  recordIds: string[];
};

const approved = { approval: "approved", retired: false } as const;

export const subjectOf = async (auth: Authoring, studyItemId: string): Promise<Subject | null> => {
  const [item] = await auth.rows("studyItem", { id: studyItemId, type: "grammar_point", ...approved });
  const [point] = item ? await auth.rows("grammarPoint", { studyItemId }) : [];
  if (!point) return null;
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
