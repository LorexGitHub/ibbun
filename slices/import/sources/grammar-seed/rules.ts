import { z } from "zod";
import { matcherRuleSchema, type MatcherRule } from "@ibbun/content-graph/authoring";
import { parsed } from "../parsed.ts";
import file from "./matcher-rules.json" with { type: "json" };

export type Rules = Map<string, MatcherRule>;

const RulesFile = z
  .array(z.strictObject({ key: z.string().regex(/^N[1-5]:\d{1,3}$/), pattern: matcherRuleSchema.shape.pattern }))
  .max(2000)
  .refine((rules) => new Set(rules.map((r) => r.key)).size === rules.length, "must not repeat a key");

export const hanabiraRules = (): Rules =>
  new Map<string, MatcherRule>(parsed(RulesFile, file, "the hanabira Matcher Rules").map(({ key, pattern }) => [key, { pattern }]));
