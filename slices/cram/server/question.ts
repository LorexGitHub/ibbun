import type { AnswerData, JapaneseAnswerData } from "@ibbun/content-graph/grade";
import type { Example, StudyItemPage } from "@ibbun/content-graph";
import type { FacetName, Question, QuestionFacet } from "../contract.ts";

const japanese = (example: Example): JapaneseAnswerData => ({
  facet: "japanese",
  accepted: example.accepted,
  alternates: example.alternates,
  knownWrong: example.knownWrong,
});

/** A Grammar Point's Example asks for the Japanese missing from its Sentence (docs/review-answer-model.md#examples-for-every-study-item-type). */
export const facetsFor = (example: Example): QuestionFacet[] => [{ facet: "japanese", label: "The missing Japanese", answerData: japanese(example) }];

/** The answer data for each facet an Example asks, keyed by facet name. The API grades against this. */
export const answerDataFor = (example: Example): Map<FacetName, AnswerData> =>
  new Map(facetsFor(example).map((f) => [f.facet, f.answerData]));

/** The Example after `after` in the page's order, wrapping round; the first when `after` is not on the page. */
const nextExample = (examples: Example[], after?: string): Example | undefined =>
  examples[(examples.findIndex((e) => e.id === after) + 1) % examples.length];

/**
 * One question about a Study Item, from the Example after `after`. Null when the item cannot be
 * practised here: it is not a Grammar Point, or it has no approved Example.
 */
export const questionFor = ({ item, examples }: StudyItemPage, after?: string): Question | null => {
  const example = nextExample(examples, after);
  if (item.type !== "grammar_point" || !example) return null;
  const { text, translationEn } = example.sentence;
  const { start, end } = example.target;
  return {
    studyItemId: item.id,
    exampleId: example.id,
    sentence: { before: text.slice(0, start), target: text.slice(start, end), after: text.slice(end) },
    translationEn,
    hint: example.hint,
    facets: facetsFor(example),
  };
};
