import { z } from "zod";

export const SingleLine = z.string().regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u);

export const urlOf = (protocols: readonly string[]) =>
  SingleLine.max(2048).refine((value) => URL.canParse(value) && protocols.includes(new URL(value).protocol), "must be a URL");
