import { grade, type GradeResult } from "@ibbun/content-graph/grade";
import type { ReviewPrompt } from "../contract.ts";

export type PromptFacet = ReviewPrompt["facets"][number];

export const SWITCH_TO_JAPANESE = "switch to Japanese input";
const FINISH_THE_KANA = "finish the kana first";
const TYPE_AN_ANSWER = "type an answer first";

/** What to tell a Learner whose try is not an answer: the nudge of an alternate, or why it was refused. */
const retryNote = (input: string, result: GradeResult, convertRomaji: boolean): string => {
  if (result.message) return result.message;
  if (/[a-z]/iu.test(input)) return convertRomaji ? FINISH_THE_KANA : SWITCH_TO_JAPANESE;
  return TYPE_AN_ANSWER;
};

/** Grades one facet the way the API will, so the Learner gets instant feedback. `note` is set when the try is not graded. */
export const tryFacet = (facet: PromptFacet, input: string, convertRomaji: boolean): { result: GradeResult; note?: string } => {
  const result = grade(facet.answerData, input);
  return result.outcome === "retry" ? { result, note: retryNote(input, result, convertRomaji) } : { result };
};

/** What the Learner has typed for a facet: nothing until they type. */
export const typedFor = (inputs: Record<string, string>, facet: string): string => {
  const { [facet]: typed = "" } = inputs;
  return typed;
};

/** The facets whose try was not an answer. When none is, the whole Review can be submitted. */
export const notAnswers = (facets: PromptFacet[], inputs: Record<string, string>, convertRomaji: boolean) =>
  facets.flatMap((facet) => {
    const input = typedFor(inputs, facet.facet);
    const { note } = tryFacet(facet, input, convertRomaji);
    return note === undefined ? [] : [{ facet: facet.facet, input, note }];
  });

/** Which of the Learner's toggles put the English translation and the Japanese Explanation on the prompt. */
export const shownByDefault = (explanations: "english" | "japanese" | "both") => ({
  translation: explanations !== "japanese",
  explanation: explanations !== "english",
});
