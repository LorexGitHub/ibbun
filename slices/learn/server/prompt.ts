import type { Example, GrammarPoint, StudyItemPage } from "@ibbun/content-graph";
import type { AnswerData, QuizPrompt } from "../contract.ts";

export type TaughtPage = StudyItemPage & { item: GrammarPoint };
export type FacetData = QuizPrompt["facets"][number];

export const isTaught = (page: StudyItemPage): page is TaughtPage => page.item.type === "grammar_point";

const japanese = (example: Example): AnswerData => ({
  facet: "japanese",
  accepted: example.accepted,
  alternates: example.alternates,
  knownWrong: example.knownWrong,
});

export const facetsOf = (_page: TaughtPage, example: Example): FacetData[] => [{ facet: "cloze", answerData: japanese(example) }];

export const sentenceOf = ({ sentence: { text }, target: { start, end } }: Example) => ({ before: text.slice(0, start), target: text.slice(start, end), after: text.slice(end) });

export const promptOf = (page: TaughtPage, example: Example, cards: QuizPrompt["cards"]): QuizPrompt => ({
  studyItemId: page.item.id,
  exampleId: example.id,
  sentence: sentenceOf(example),
  translationEn: example.sentence.translationEn,
  japaneseExplanation: page.item.japaneseExplanation,
  facets: facetsOf(page, example),
  cards,
});
