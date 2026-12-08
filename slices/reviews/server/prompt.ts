import type { Example, GrammarPoint, StudyItemPage } from "@ibbun/content-graph";
import type { ReviewPrompt } from "../contract.ts";

export type GrammarPointPage = StudyItemPage & { item: GrammarPoint };

/** Grammar Points are the only Study Item that is reviewed. A Word or a Kanji is dictionary data, not asked. */
export const isReviewable = (page: StudyItemPage): page is GrammarPointPage => page.item.type === "grammar_point";

/** Each Review rotates to a different approved Example: the one after the last used, wrapping round. */
export const pickExample = (examples: Example[], lastExampleId: string | undefined): Example | undefined => {
  const last = examples.findIndex((e) => e.id === lastExampleId);
  return examples[(last + 1) % examples.length];
};

/** The cloze every Review asks, with the answer data `grade()` takes. */
export const facetsOf = (example: Example): ReviewPrompt["facets"] => [
  { facet: "cloze", answerData: { facet: "japanese", accepted: example.accepted, alternates: example.alternates, knownWrong: example.knownWrong } },
];

export const promptOf = (page: GrammarPointPage, example: Example): ReviewPrompt => {
  const { text } = example.sentence;
  const { start, end } = example.target;
  return {
    studyItemId: page.item.id,
    exampleId: example.id,
    sentence: { before: text.slice(0, start), target: text.slice(start, end), after: text.slice(end) },
    translationEn: example.sentence.translationEn,
    japaneseExplanation: page.item.japaneseExplanation,
    hint: example.hint,
    facets: facetsOf(example),
  };
};
