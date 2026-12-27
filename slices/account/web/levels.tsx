import { useEffect, useState } from "react";
import { JLPT_LEVELS } from "@ibbun/shared";
import type { ActiveLevels } from "../contract.ts";
import { Notice, useOutcome } from "./form.tsx";
import { useLevels } from "./client.ts";

const LEVELS: ActiveLevels["levels"] = [...JLPT_LEVELS, "unlevelled"];
type Level = ActiveLevels["levels"][number];

const labelOf = (level: Level) => (level === "unlevelled" ? "Unlevelled" : level);

export const switchLevel = (levels: Level[], level: Level, on: boolean): Level[] | null => {
  const next = on ? [...levels, level] : levels.filter((l) => l !== level);
  return next.length ? LEVELS.filter((l) => next.includes(l)) : null;
};

export const ActiveLevelsSection = () => {
  const client = useLevels();
  const { outcome, run } = useOutcome();
  const [levels, setLevels] = useState<Level[] | null>(null);
  useEffect(() => {
    void client.get().then((r) => r.ok && setLevels(r.data.levels));
  }, [client]);
  if (!levels) return null;

  const save = async (next: Level[]) => {
    const result = await client.save(next);
    if (result.ok) setLevels(result.data.levels);
    await run(Promise.resolve(result), "Saved.");
  };

  return (
    <fieldset className="account-form" aria-label="Active Levels">
      <h3>Active Levels</h3>
      <div className="segments">
        {LEVELS.map((level) => {
          const on = levels.includes(level);
          return (
            <label key={level}>
              <input
                type="checkbox"
                checked={on}
                disabled={on && switchLevel(levels, level, false) === null}
                onChange={(e) => {
                  const next = switchLevel(levels, level, e.target.checked);
                  if (next) void save(next);
                }}
              />
              {labelOf(level)}
            </label>
          );
        })}
      </div>
      <p>Learn offers cards from these levels. Your progress stays when you turn one off.</p>
      <Notice outcome={outcome} />
    </fieldset>
  );
};
