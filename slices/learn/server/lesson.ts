import type { Example } from "@ibbun/content-graph";
import { patternOf } from "@ibbun/content-graph/pattern";
import { LESSON_EXAMPLES, type Lesson } from "../contract.ts";
import { sentenceOf, type TaughtPage } from "./prompt.ts";

export const lessonOf = ({ item }: TaughtPage, examples: Example[]): Lesson => ({
  studyItemId: item.id,
  title: item.title,
  pattern: patternOf(item.title),
  meaning: item.meaning,
  formation: item.formation,
  casualForms: item.forms.filter((f) => f.register === "casual").map((f) => f.text),
  notes: item.notes,
  japaneseExplanation: item.japaneseExplanation,
  examples: examples.slice(0, LESSON_EXAMPLES).map((example) => ({ ...sentenceOf(example), translationEn: example.sentence.translationEn })),
});
