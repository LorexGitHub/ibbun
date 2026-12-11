import type { Example, GrammarPoint, StudyItemPage } from "@ibbun/content-graph";
import type { AnswerData, QuizPrompt } from "../contract.ts";

export type TaughtPage = StudyItemPage & { item: GrammarPoint };
export type FacetData = QuizPrompt["facets"][number];

/** Grammar Points are the only Study Item Learn teaches (ADR 0019). */
export const isTaught = (page: StudyItemPage): page is TaughtPage => page.item.type === "grammar_point";

const japanese = (example: Example): AnswerData => ({
  facet: "japanese",
  accepted: example.accepted,
  alternates: example.alternates,
  knownWrong: example.knownWrong,
});

/** The facets a quiz question asks, each with the answer data `grade()` takes. */
export const facetsOf = (_page: TaughtPage, example: Example): FacetData[] => [{ facet: "cloze", answerData: japanese(example) }];

export const promptOf = (page: TaughtPage, example: Example): QuizPrompt => {
  const { text } = example.sentence;
  const { start, end } = example.target;
  return {
    studyItemId: page.item.id,
    exampleId: example.id,
    sentence: { before: text.slice(0, start), target: text.slice(start, end), after: text.slice(end) },
    translationEn: example.sentence.translationEn,
    japaneseExplanation: page.item.japaneseExplanation,
    facets: facetsOf(page, example),
  };
};
