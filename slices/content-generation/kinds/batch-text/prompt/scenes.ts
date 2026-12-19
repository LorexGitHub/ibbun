import { z } from "zod";
import { parseStrict, text } from "../../../parse.ts";
import { SituationTag } from "./points.ts";

const Slug = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);

export const Setting = z.strictObject({
  id: Slug,
  description: text(300),
  tags: z.array(SituationTag).min(1).max(12),
});
export type Setting = z.infer<typeof Setting>;

export const Genre = z.strictObject({ id: Slug, instruction: text(300) });
export type Genre = z.infer<typeof Genre>;

const SETTINGS_RAW: unknown = [
  { id: "school-club", description: "a school club room after classes, on a weekday afternoon", tags: ["introductions", "questions", "belongings", "daily-actions", "rules", "permission"] },
  { id: "town-park", description: "a small neighbourhood park on a sunny Saturday afternoon", tags: ["places", "daily-actions", "plans", "questions", "wishes"] },
  { id: "station-cafe", description: "a cafe near the station in the early evening", tags: ["introductions", "questions", "daily-actions", "refusals", "wishes", "reasons"] },
  { id: "library", description: "a quiet city library on a rainy afternoon", tags: ["places", "belongings", "questions", "rules", "permission", "refusals"] },
  { id: "friends-home", description: "a friend's home during a visit one evening", tags: ["introductions", "belongings", "places", "daily-actions", "questions", "refusals", "permission", "plans"] },
  { id: "shopping-street", description: "a shopping street on the way home from work", tags: ["places", "belongings", "questions", "daily-actions", "comparisons", "reasons"] },
  { id: "kitchen", description: "a shared kitchen while two people cook dinner", tags: ["daily-actions", "belongings", "questions", "refusals", "introductions", "rules"] },
  { id: "train-trip", description: "a day trip by train, from the afternoon into the evening", tags: ["places", "plans", "questions", "daily-actions", "reasons", "wishes"] },
];

const GENRES_RAW: unknown = [
  { id: "story", instruction: "a short story told by a narrator" },
  { id: "diary", instruction: "a diary entry written by one of the two characters about this afternoon or evening" },
  { id: "letter", instruction: "a letter from one character to the other, looking back on the day" },
  { id: "dialogue", instruction: "a story told mostly through the conversation between the two characters, with a few narrator lines" },
  { id: "email", instruction: "an email one character writes to a friend, telling what happened with the other character" },
  { id: "report", instruction: "a short class report in which a student tells what happened to two people one afternoon" },
];

export const SETTINGS: readonly Setting[] = parseStrict(z.array(Setting).min(1), SETTINGS_RAW, "settings");
export const GENRES: readonly Genre[] = parseStrict(z.array(Genre).min(1), GENRES_RAW, "genres");
