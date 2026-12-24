import { useEffect } from "react";
import { createPortal } from "react-dom";

type Props<K extends string> = { keys: K[]; current: K; name: string; note: string; onPick: (key: K) => void; days: string[][]; day: string; onDay: (day: string) => void };

export const PrototypeSwitcher = <K extends string>({ keys, current, name, note, onPick, days, day, onDay }: Props<K>) => {
  const step = (by: number) => onPick(keys[(keys.indexOf(current) + by + keys.length) % keys.length]!);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  return createPortal(
    <div className="pt-bar" role="toolbar" aria-label="Prototype">
      <button type="button" aria-label="Previous variant" onClick={() => step(-1)}>←</button>
      <b>{current === "now" ? name : `${current}: ${name}`}</b>
      <button type="button" aria-label="Next variant" onClick={() => step(1)}>→</button>
      <select aria-label="Sample day" value={day} onChange={(e) => onDay(e.target.value)}>
        {days.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      {note && <small>{note}</small>}
    </div>,
    document.body,
  );
};
