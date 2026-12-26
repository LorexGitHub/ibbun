import { z } from "zod";
import { StudyItemId } from "@ibbun/shared";
import { parseStrict, text } from "../../../parse.ts";
import n1 from "./pools/n1.json" with { type: "json" };
import n2 from "./pools/n2.json" with { type: "json" };
import n3 from "./pools/n3.json" with { type: "json" };
import n4 from "./pools/n4.json" with { type: "json" };
import n5 from "./pools/n5.json" with { type: "json" };

export const SITUATION_TAGS = ["introductions", "daily-actions", "places", "questions", "belongings", "refusals", "rules", "plans", "permission", "wishes", "reasons", "comparisons"] as const;
export const SituationTag = z.enum(SITUATION_TAGS);
export type SituationTag = z.infer<typeof SituationTag>;

export const PointPool = z.strictObject({
  form: text(200),
  situation: text(400),
  situationTags: z.array(SituationTag).min(1).max(4),
  examples: z.array(text(200)).min(3).max(5),
});
export type PointPool = z.infer<typeof PointPool>;

// why: an import gives each Grammar Point a random id, so only its source key is the same in every database
const SourceKey = z.string().regex(/^(hanabira:N[1-5]:\d{1,3}|tanos:\d{1,6})$/);
export const PointPools = z.record(z.union([StudyItemId, SourceKey]), PointPool);
export type PointPools = z.infer<typeof PointPools>;

export type Point = PointPool & { id: StudyItemId };

const FIXTURE: unknown = {
  "00000058-0000-7000-8000-000000000091": {
    form: "N + です",
    situation: "someone says what a person or thing is, politely, as a plain statement of identity",
    situationTags: ["introductions"],
    examples: ["わたしは学生です。", "これはペンです。", "あの人は先生です。"],
  },
  "00000058-0000-7000-8000-000000000102": {
    form: "N + は (topic)",
    situation: "someone names a topic first, then says something about it",
    situationTags: ["introductions"],
    examples: ["わたしは田中です。", "今日は月曜日です。", "この本は新しいです。"],
  },
  "00000058-0000-7000-8000-000000000113": {
    form: "N + が (subject)",
    situation: "someone points out that something exists or is happening, new information the listener did not have",
    situationTags: ["places"],
    examples: ["雨が降っています。", "犬がいます。", "庭に花があります。"],
  },
  "00000058-0000-7000-8000-000000000124": {
    form: "N + を + V (object)",
    situation: "someone does something to a thing: eat, read, buy, watch",
    situationTags: ["daily-actions"],
    examples: ["パンを食べます。", "本を読みます。", "テレビを見ます。"],
  },
  "00000058-0000-7000-8000-000000000135": {
    form: "N + に + 行く／来る (destination)",
    situation: "someone goes to or comes to a place, and the place is the goal of the movement",
    situationTags: ["places"],
    examples: ["学校に行きます。", "東京に来ました。", "友だちの家に行きます。"],
  },
  "00000058-0000-7000-8000-000000000146": {
    form: "N + で + V (place of action)",
    situation: "someone does an action somewhere, and the place is where the action happens",
    situationTags: ["daily-actions", "places"],
    examples: ["図書館で勉強します。", "公園で遊びます。", "店で買い物をします。"],
  },
  "00000058-0000-7000-8000-000000000157": {
    form: "N + も (also)",
    situation: "someone says that a second person or thing is the same as the first one just mentioned",
    situationTags: ["introductions"],
    examples: ["わたしも行きます。", "これも好きです。", "田中さんも学生です。"],
  },
  "00000058-0000-7000-8000-000000000168": {
    form: "N + の + N (possessive)",
    situation: "someone says whose thing it is, or what kind of thing it is, by joining two nouns",
    situationTags: ["belongings"],
    examples: ["これはわたしの本です。", "日本語の先生です。", "友だちのかばんです。"],
  },
  "00000058-0000-7000-8000-000000000179": {
    form: "sentence + か (question)",
    situation: "someone asks another person a yes or no question and the other person answers",
    situationTags: ["questions"],
    examples: ["学生ですか。", "コーヒーを飲みますか。", "あしたは雨ですか。"],
  },
  "00000058-0000-7000-8000-000000000190": {
    form: "V-ます stem + ません (polite negative)",
    situation: "someone says they do not do something, or will not, politely",
    situationTags: ["refusals"],
    examples: ["肉を食べません。", "今日は行きません。", "お酒を飲みません。"],
  },
};

export const POINTS: PointPools = {
  ...parseStrict(PointPools, FIXTURE, "fixture pools"),
  ...parseStrict(PointPools, n5, "N5 pools"),
  ...parseStrict(PointPools, n4, "N4 pools"),
  ...parseStrict(PointPools, n3, "N3 pools"),
  ...parseStrict(PointPools, n2, "N2 pools"),
  ...parseStrict(PointPools, n1, "N1 pools"),
};

export const poolFor = (keys: readonly string[], pools: PointPools = POINTS): PointPool | undefined =>
  Object.entries(pools).find(([key]) => keys.includes(key))?.[1];
