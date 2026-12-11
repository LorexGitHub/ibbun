import type { JlptLevel } from "@ibbun/shared";
import { LEVELS, type Level } from "../contract.ts";

const labelOf = (level: Level) => (level === "unlevelled" ? "Unlevelled" : level);

/**
 * Where Learn draws from: one level at a time, shown as a strip. A door opened for one level (`filter`) says that
 * level instead of the saved one.
 */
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
