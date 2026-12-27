import type { Example, StudyItemPage } from "@ibbun/content-graph";
import type { FacetName, GrabCard, Question, QuestionFacet } from "../contract.ts";

export const facetsFor = (example: Example): QuestionFacet[] => [
  {
    facet: "japanese",
    label: "The missing Japanese",
    answerData: { facet: "japanese", accepted: example.accepted, alternates: example.alternates, knownWrong: example.knownWrong },
  },
];

export const answerDataFor = (example: Example): Map<FacetName, QuestionFacet["answerData"]> => new Map(facetsFor(example).map((f) => [f.facet, f.answerData]));

export const exampleAfter = ({ examples }: StudyItemPage, after?: string): Example | undefined => examples[(examples.findIndex((e) => e.id === after) + 1) % examples.length];

export const questionFor = ({ item }: StudyItemPage, example: Example, cards: GrabCard[]): Question => {
  const { text, translationEn } = example.sentence;
  const { start, end } = example.target;
  return {
    studyItemId: item.id,
    exampleId: example.id,
    sentence: { before: text.slice(0, start), target: text.slice(start, end), after: text.slice(end) },
    translationEn,
    hint: example.hint,
    facets: facetsFor(example),
    cards,
  };
};
