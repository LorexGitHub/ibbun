import { z } from "zod";
import { parsed } from "../parsed.ts";
import file from "./hanabira-review.json" with { type: "json" };

export type ReviewedExample = { spanStart: number; blank: string; reading: string };
export type Review = { titles: Map<string, string>; examples: Map<string, Map<string, ReviewedExample>>; repeats: Map<string, string> };

const Key = z.string().regex(/^N[1-5]:\d{1,3}$/);
const Title = z.string().max(200).regex(/\S/u, "must not be empty");
const Marked = z.string().max(500).regex(/^[^【】]*【[^【】]+】[^【】]*$/u, "must mark one blank with 【】");
const Reading = z.string().max(50).regex(/^[ぁ-ゖー]+$/u, "must be hiragana");
const ReviewFile = z
  .array(z.union([z.strictObject({ key: Key, title: Title, examples: z.record(Marked, Reading) }), z.strictObject({ key: Key, sameAs: Key })]))
  .max(2000)
  .refine((points) => new Set(points.map((p) => p.key)).size === points.length, "must not repeat a key");

const exampleOf = ([marked, reading]: [string, string]): [string, ReviewedExample] => {
  const [before = "", blank = "", after = ""] = marked.split(/[【】]/u);
  return [before + blank + after, { spanStart: before.length, blank, reading }];
};

export const parseReview = (value: unknown): Review => {
  const review: Review = { titles: new Map(), examples: new Map(), repeats: new Map() };
  for (const point of parsed(ReviewFile, value, "the hanabira review")) {
    if ("sameAs" in point) review.repeats.set(point.key, point.sameAs);
    else {
      review.titles.set(point.key, point.title);
      review.examples.set(point.key, new Map(Object.entries(point.examples).map(exampleOf)));
    }
  }
  return review;
};

export const hanabiraReview = (): Review => parseReview(file);
