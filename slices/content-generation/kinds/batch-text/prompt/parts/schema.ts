import { JlptLevel } from "@ibbun/shared";
import { z } from "zod";
import { text } from "../../../../parse.ts";
import { SituationTag } from "../points.ts";

const Id = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const Ids = z.array(Id).min(1).max(20);

export const Place = z.strictObject({ id: Id, description: text(300), tags: z.array(SituationTag).min(1).max(12) });
export type Place = z.infer<typeof Place>;

export const ThemeWord = z.strictObject({ text: text(30), reading: text(60), meaning: text(100) });
export type ThemeWord = z.infer<typeof ThemeWord>;

export const NameStyle = z.enum(["japanese", "katakana", "fantasy"]);

export const Name = z.strictObject({ text: text(30), reading: text(60), style: NameStyle });
export type Name = z.infer<typeof Name>;

export const World = z.strictObject({
  id: Id,
  level: JlptLevel,
  description: text(300),
  themeWords: z.array(ThemeWord).max(5),
  nameStyles: z.array(NameStyle).min(1).max(3),
  genres: Ids,
  places: z.array(Place).min(1).max(100),
});
export type World = z.infer<typeof World>;

export const PlotShape = z.strictObject({ id: Id, instruction: text(300), endings: Ids });
export type PlotShape = z.infer<typeof PlotShape>;

const Extra = z.array(z.strictObject({ id: Id, description: text(100) })).min(1).max(200);
export const Extras = z.strictObject({ moods: Extra, objects: Extra, endings: Extra });
export type Extras = z.infer<typeof Extras>;
