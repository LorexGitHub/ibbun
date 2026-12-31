import { z } from "zod";
import { parseStrict, text } from "../../../parse.ts";

const Slug = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);

export const Genre = z.strictObject({ id: Slug, instruction: text(300) });
export type Genre = z.infer<typeof Genre>;

const GENRES_RAW: unknown = [
  { id: "story", instruction: "a short story told by a narrator" },
  { id: "diary", instruction: "a diary entry written by one of the characters about what happened" },
  { id: "letter", instruction: "a letter from one of the characters, looking back on what happened" },
  { id: "dialogue", instruction: "a story told mostly through conversation, with a few narrator lines" },
  { id: "email", instruction: "an email one character writes to a friend, telling what happened" },
  { id: "report", instruction: "a short class report in which a student tells what happened to someone" },
];

export const GENRES: readonly Genre[] = parseStrict(z.array(Genre).min(1), GENRES_RAW, "genres");
