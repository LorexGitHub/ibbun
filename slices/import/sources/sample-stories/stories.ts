import { z } from "zod";
import { SAMPLE_STORIES } from "@ibbun/content-graph";
import { parsed } from "../parsed.ts";
import file from "./stories.json" with { type: "json" };

const Written = z.string().min(1).max(100);
const Token = z.strictObject({
  surface: Written,
  reading: Written,
  lemma: Written,
  partOfSpeech: z.array(Written).max(6),
  conjugationForm: Written.nullable(),
  jmdict: z.string().regex(/^\d{7}$/).optional(),
});
const Offset = z.number().int().min(0).max(500);
const Sentence = z.strictObject({
  translationEn: z.string().min(1).max(500),
  tokens: z.array(Token).min(1).max(100),
  grammar: z.array(z.strictObject({ hanabira: z.string().regex(/^N[1-5]:\d{1,3}$/), start: Offset, end: Offset })).max(20),
});
const Stories = z.array(z.strictObject({ title: Written, sentences: z.array(Sentence).min(1).max(50) })).length(SAMPLE_STORIES.passageIds.length);

export type SampleStory = z.infer<typeof Stories>[number];
export type SampleSentence = SampleStory["sentences"][number];

export const sampleStories = (): SampleStory[] => parsed(Stories, file, "the sample stories");
