import type { Example } from "@ibbun/content-graph";
import type { Lesson } from "../contract.ts";
import type { TaughtPage } from "./prompt.ts";

export const lessonOf = ({ item }: TaughtPage, example: Example): Lesson => ({
  studyItemId: item.id,
  title: item.title,
  meaning: item.meaning,
  formation: item.formation,
  casualForms: item.forms.filter((f) => f.register === "casual").map((f) => f.text),
  notes: item.notes,
  japaneseExplanation: item.japaneseExplanation,
  example: { japanese: example.sentence.text, translationEn: example.sentence.translationEn },
});
