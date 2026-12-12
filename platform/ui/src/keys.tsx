import { useLayoutEffect, useRef } from "react";

export type Press = Pick<KeyboardEvent, "key" | "target" | "isComposing" | "repeat" | "ctrlKey" | "metaKey" | "altKey">;

const within = (target: EventTarget | null, selector: string) => target instanceof Element && target.closest(selector) !== null;

const held = (press: Press) => press.repeat || press.ctrlKey || press.metaKey || press.altKey;

const freeAt = (key: string, target: EventTarget | null) =>
  key === "Escape" || !within(target, key === "Enter" ? "button, a, summary" : "input, textarea, select, [contenteditable]");

export const keyRuns = (press: Press): boolean =>
  !press.isComposing && !held(press) && !within(press.target, "[role=dialog]") && freeAt(press.key, press.target);

export const useKey = (key: string | undefined, act: () => void) => {
  const latest = useRef(act);
  latest.current = act;
  useLayoutEffect(() => {
    if (!key) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== key || !keyRuns(event)) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [key]);
};

const MARKS: Record<string, string> = { Enter: "↵", Escape: "Esc" };

export const KeyMark = ({ of }: { of: string }) => (
  <kbd className="key-mark" aria-hidden="true">
    {MARKS[of] || of}
  </kbd>
);
