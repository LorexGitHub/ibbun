import type { Authoring } from "@ibbun/content-graph/authoring";
import { currentLevel } from "@ibbun/content-graph/levels";
import { subjectOf as grammarSubject, type Subject } from "../example-sentence/subject.ts";

const approved = { approval: "approved", retired: false } as const;
const byPosition = <T extends { position: number }>(rows: T[]) => [...rows].sort((a, b) => a.position - b.position);

const wordFacts = async (auth: Authoring, id: string): Promise<Pick<Subject, "facts" | "recordIds"> | null> => {
  const [forms, readings, senses] = await Promise.all([
    auth.rows("wordForm", { wordId: id, ...approved }),
    auth.rows("wordReading", { wordId: id, ...approved }),
    auth.rows("wordSense", { wordId: id, ...approved }),
  ]);
  if (!forms.length && !readings.length) return null;
  return {
    facts: [
      `Word: ${byPosition(forms).map((f) => f.text).join("、")}`,
      `Reading: ${byPosition(readings).map((r) => r.text).join("、")}`,
      ...byPosition(senses).map((s) => `Meaning: ${s.glosses.join("; ")} (${s.partsOfSpeech.join(", ")})`),
    ],
    recordIds: [...forms, ...readings, ...senses].map((r) => r.id),
  };
};

const kanjiFacts = async (auth: Authoring, id: string): Promise<Pick<Subject, "facts" | "recordIds"> | null> => {
  const [kanji] = await auth.rows("kanji", { studyItemId: id });
  if (!kanji) return null;
  return {
    facts: [
      `Kanji: ${kanji.literal}`,
      `Meanings: ${kanji.meanings.join(", ")}`,
      `On readings: ${kanji.onReadings.join("、")}`,
      `Kun readings: ${kanji.kunReadings.join("、")}`,
    ],
    recordIds: [],
  };
};

/** The Study Item a Reading Passage's batch holds, as the prompt describes it: a Word, a Kanji or a Grammar Point. */
export const subjectOf = async (auth: Authoring, studyItemId: string): Promise<Subject | null> => {
  const [item] = await auth.rows("studyItem", { id: studyItemId, ...approved });
  if (!item) return null;
  if (item.type === "grammar_point") return grammarSubject(auth, studyItemId);
  const found = item.type === "word" ? await wordFacts(auth, studyItemId) : item.type === "kanji" ? await kanjiFacts(auth, studyItemId) : null;
  if (!found) return null;
  const current = currentLevel(await auth.rows("levelCandidate", { studyItemId }));
  const level = current === null ? "N1" : current;
  return { level, facts: found.facts, recordIds: [studyItemId, ...found.recordIds] };
};
