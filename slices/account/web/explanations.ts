import type { Preferences } from "@ibbun/learner/client";

export type Explanations = Preferences["explanations"];
export type Language = "english" | "japanese";

export const shows = (value: Explanations, language: Language): boolean => value === "both" || value === language;

export const switchLanguage = (value: Explanations, language: Language, on: boolean): Explanations | null => {
  const other: Language = language === "english" ? "japanese" : "english";
  const otherOn = shows(value, other);
  if (on) return otherOn ? "both" : language;
  return otherOn ? other : null;
};
