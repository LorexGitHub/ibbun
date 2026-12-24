import type { Example, GrammarPoint, StudyItemPage } from "@ibbun/content-graph";
import { patternOf } from "@ibbun/content-graph/pattern";
import type { GrabCard, ReviewPrompt } from "../contract.ts";
import type { Asked } from "./mat.ts";

export type GrammarPointPage = StudyItemPage & { item: GrammarPoint };

export type Asking = { page: GrammarPointPage; example: Example };

export const isReviewable = (page: StudyItemPage): page is GrammarPointPage => page.item.type === "grammar_point";

export const pickExample = (examples: Example[], lastExampleId: string | undefined): Example | undefined => {
  const last = examples.findIndex((e) => e.id === lastExampleId);
  return examples[(last + 1) % examples.length];
};

export const facetsOf = (example: Example): ReviewPrompt["facets"] => [
  { facet: "cloze", answerData: { facet: "japanese", accepted: example.accepted, alternates: example.alternates, knownWrong: example.knownWrong } },
];

export const cardOf = ({ id, title, meaning }: Pick<GrammarPoint, "id" | "title" | "meaning">): GrabCard => ({ studyItemId: id, pattern: patternOf(title), meaning });

export const askedOf = ({ page, example }: Asking): Asked => ({
  target: cardOf(page.item),
  answers: [
    example.sentence.text.slice(example.target.start, example.target.end),
    ...example.accepted.flatMap((a) => (a.reading ? [a.written, a.reading] : [a.written])),
    ...example.alternates.map((a) => a.written),
  ],
  linked: page.links.map((link) => link.grammarPoint.id),
});

export const promptOf = ({ page, example }: Asking, mat: Pick<ReviewPrompt, "answer" | "cards">): ReviewPrompt => {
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
    ...mat,
  };
};
