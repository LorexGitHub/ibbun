import type { JlptLevel } from "@ibbun/shared";
import { LEVELS, type Level } from "../contract.ts";
import { t } from "./words.ts";

const labelOf = (level: Level) => (level === "unlevelled" ? t("Unlevelled") : level);

export const SourceChooser = ({ levels, filter, onChange }: { levels: Level[]; filter?: JlptLevel; onChange: (levels: Level[]) => void }) => {
  const chosen = filter ?? levels[0] ?? "N5";
  return (
    <fieldset role="radiogroup" aria-label={t("Level")} className="source">
      {LEVELS.map((level) => (
        <label key={level} className="source-choice">
          <input type="radio" className="visually-hidden" name="learn-level" checked={chosen === level} onChange={() => onChange([level])} />
          {labelOf(level)}
        </label>
      ))}
    </fieldset>
  );
};
