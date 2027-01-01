import { useEffect, useRef, useState } from "react";
import type { GrammarMark, LookupRequest, LookupView, MarkRequest, TextView } from "../contract.ts";
import { hitKey, type StoryRun, type WordId } from "./pieces.ts";

export type Verdict = MarkRequest["mark"];
export type Open = { kind: "grammar_point"; hit: GrammarMark; at: string } | { kind: "word"; id: WordId; at: string } | { kind: "story"; run: StoryRun; at: string };
export type Looked = { state: "loading" } | { state: "failed" } | { state: "ready"; lookup: LookupView };

type LookUp = (request: LookupRequest) => Promise<LookupView>;
type SaveMark = (mark: MarkRequest) => Promise<void>;

type Sought = Exclude<Open, { kind: "story" }>;

const targetOf = (open: Sought) => (open.kind === "word" ? open.id : open.hit.id);

const LOADING: Looked = { state: "loading" };

export const useLookup = (open: Open | null, passageId: TextView["passageId"], onLookup: LookUp): Looked => {
  const seen = useRef(new Map<string, Promise<LookupView>>());
  const [found, setFound] = useState<{ open: Open | null; looked: Looked }>({ open: null, looked: LOADING });
  useEffect(() => {
    if (!open || open.kind === "story") return;
    let live = true;
    const targetId = targetOf(open);
    const before = seen.current.get(targetId);
    const asked = before === undefined ? onLookup({ kind: open.kind, targetId, passageId }) : before;
    seen.current.set(targetId, asked);
    asked.then(
      (lookup) => live && setFound({ open, looked: { state: "ready", lookup } }),
      () => {
        seen.current.delete(targetId);
        if (live) setFound({ open, looked: { state: "failed" } });
      },
    );
    return () => {
      live = false;
    };
  }, [open]);
  return found.open === open ? found.looked : LOADING;
};

export const useMarks = (saved: MarkRequest[], onMark: SaveMark | null) => {
  const [marked, setMarked] = useState(() => new Map(saved.map(({ grammarPointId, occurrence, mark }) => [hitKey({ id: grammarPointId, occurrence }), mark])));
  const save = async (hit: GrammarMark, mark: Verdict, onSave: SaveMark) => {
    await onSave({ grammarPointId: hit.id, occurrence: hit.occurrence, mark });
    setMarked((all) => new Map(all).set(hitKey(hit), mark));
  };
  return {
    verdictOf: (hit: GrammarMark) => marked.get(hitKey(hit)),
    mark: onMark && ((hit: GrammarMark, mark: Verdict) => save(hit, mark, onMark)),
  };
};

export type Marks = ReturnType<typeof useMarks>;

// why: Esc also leaves the whole session, from a window listener, so an open card has to take the key first
export const useEscape = (active: boolean, act: () => void) => {
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => {
    if (!active) return;
    const take = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      latest.current();
    };
    window.addEventListener("keydown", take, true);
    return () => window.removeEventListener("keydown", take, true);
  }, [active]);
};
