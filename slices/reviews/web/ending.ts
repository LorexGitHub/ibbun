import type { StudyItemId } from "@ibbun/shared";
import { language } from "@ibbun/ui";
import { t } from "./words.ts";

export type Outcome = { studyItemId: StudyItemId; pattern: string; passed: boolean };

const FAN = 5;

export const fanned = (outcomes: Outcome[]): Outcome[] => [...outcomes.filter((o) => !o.passed), ...outcomes.filter((o) => o.passed)].slice(0, FAN);

export const cramHref = (outcomes: Outcome[]): string | null => {
  const lapses = outcomes.filter((o) => !o.passed).map((o) => o.studyItemId);
  return lapses.length ? `/cram?items=${lapses.join(",")}` : null;
};

const two = (n: number) => String(n).padStart(2, "0");

export const clearUntil = (nextDue: string | null | undefined, now: Date): string | null => {
  if (!nextDue) return null;
  const at = new Date(nextDue);
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  if (at.toDateString() === now.toDateString()) return t("Clear until {time}", { time });
  return t("Clear until {month} {day}, {time}", { month: at.toLocaleString(language(), { month: "short" }), day: at.getDate(), time });
};
