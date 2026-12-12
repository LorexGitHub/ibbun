import { useSyncExternalStore, type MouseEvent } from "react";
import { JLPT_LEVELS, type JlptLevel } from "@ibbun/shared";

const PARAM = "level";
const CHANGED = "ibbun:level-filter";

export const levelIn = (search: string): JlptLevel | undefined => {
  const named = new URLSearchParams(search).get(PARAM)?.toUpperCase();
  return JLPT_LEVELS.find((level) => level === named);
};

export const levelQuery = (level: JlptLevel | undefined) => (level ? `?${PARAM}=${level}` : "");

const subscribe = (notify: () => void) => {
  window.addEventListener(CHANGED, notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("popstate", notify);
  };
};

const CHOICES: { label: string; level: JlptLevel | undefined }[] = [{ label: "All", level: undefined }, ...JLPT_LEVELS.map((level) => ({ label: level, level }))];

export const useLevelFilter = (): JlptLevel | undefined =>
  useSyncExternalStore(
    subscribe,
    () => levelIn(window.location.search),
    () => undefined,
  );

const addressFor = (level: JlptLevel | undefined) => {
  const query = new URLSearchParams(window.location.search);
  query.delete(PARAM);
  if (level) query.set(PARAM, level.toLowerCase());
  return window.location.pathname + (query.size ? `?${query}` : "");
};

const modified = (event: MouseEvent) => event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

export const LevelFilter = () => {
  const active = useLevelFilter();
  const choose = (level: JlptLevel | undefined) => (event: MouseEvent) => {
    if (modified(event)) return;
    event.preventDefault();
    window.history.pushState(window.history.state, "", addressFor(level));
    window.dispatchEvent(new Event(CHANGED));
  };
  return (
    <nav aria-label="Level filter" className="level-filter">
      {CHOICES.map(({ label, level }) => (
        <a key={label} href={addressFor(level)} aria-current={level === active ? "true" : undefined} onClick={choose(level)}>
          {label}
        </a>
      ))}
    </nav>
  );
};
