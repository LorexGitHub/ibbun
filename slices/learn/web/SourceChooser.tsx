import type { JlptLevel } from "@ibbun/shared";
import { LEVELS, type Level } from "../contract.ts";

const labelOf = (level: Level) => (level === "unlevelled" ? "Unlevelled" : level);

export const SourceChooser = ({ levels, filter, onChange }: { levels: Level[]; filter?: JlptLevel; onChange: (levels: Level[]) => void }) => {
  const chosen = filter ?? levels[0] ?? "N5";
  return (
    <div className="source">
      <fieldset role="radiogroup" aria-label="Level" className="source-levels">
        {LEVELS.map((level) => (
          <label key={level} className="source-choice">
            <input type="radio" className="visually-hidden" name="learn-level" checked={chosen === level} onChange={() => onChange([level])} />
            {labelOf(level)}
          </label>
        ))}
      </fieldset>
    </div>
  );
};
