import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { useLevelFilter } from "@ibbun/ui";
import { PlacementList, PlacementResult, type JlptLevel } from "../contract.ts";
import { sweepAway } from "./motion.ts";
import { openItems, PlacementView, type Shown } from "./PlacementView.tsx";

const flipped = (chosen: ReadonlySet<string>, ids: string[]): ReadonlySet<string> => {
  const next = new Set(chosen);
  const all = ids.every((id) => next.has(id));
  for (const id of ids) all ? next.delete(id) : next.add(id);
  return next;
};

const NOT_LOADED: Shown = { state: "failed", message: "Placement could not load this level." };

const fetchList = async (level: JlptLevel): Promise<Shown> => {
  const res = await fetch(`/api/placement/${level}`);
  if (res.status === 401) return { state: "failed", message: "Log in to use Placement." };
  const parsed = res.ok ? PlacementList.safeParse(await res.json()) : null;
  return parsed?.success ? { state: "ready", items: parsed.data.items } : NOT_LOADED;
};

const saveChoice = async (level: JlptLevel, studyItemIds: string[]): Promise<boolean> => {
  const res = await fetch(`/api/placement/${level}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ studyItemIds }),
  });
  return res.ok && PlacementResult.safeParse(await res.json()).success;
};

const useLevel = () => {
  const inAddress = useLevelFilter();
  const [level, setLevel] = useState<JlptLevel>(inAddress || "N5");
  useEffect(() => {
    if (inAddress) setLevel(inAddress);
  }, [inAddress]);
  return [level, setLevel] as const;
};

const chosenCards = () => [...document.querySelectorAll('.pick[aria-pressed="true"] > .pick-card')];

type Desk = { shown: Shown; chosen: ReadonlySet<string>; message: string | null; saving: boolean };

const CLEAR: Desk = { shown: { state: "loading" }, chosen: new Set(), message: null, saving: false };

export const PlacementScreen = () => {
  const navigate = useNavigate();
  const [level, setLevel] = useLevel();
  const [desk, setDesk] = useState(CLEAR);
  const visit = useRef<object>(null);
  const change = (part: Partial<Desk>) => setDesk((now) => ({ ...now, ...part }));

  useEffect(() => {
    const mine = {};
    visit.current = mine;
    const show = (shown: Shown) => {
      if (visit.current === mine) change({ shown });
    };
    setDesk(CLEAR);
    fetchList(level).then(show, () => show(NOT_LOADED));
    return () => {
      visit.current = null;
    };
  }, [level]);

  const flip = (ids: string[]) => setDesk((now) => ({ ...now, chosen: flipped(now.chosen, ids), message: null }));

  const submit = async () => {
    const mine = visit.current;
    change({ saving: true, message: null });
    const saved = await saveChoice(level, [...desk.chosen]).catch(() => false);
    if (visit.current !== mine) return;
    if (!saved) return change({ saving: false, message: "Placement could not save your cards." });
    await sweepAway(chosenCards());
    if (visit.current === mine) navigate(`/browse?level=${level.toLowerCase()}`);
  };

  return (
    <PlacementView {...desk} level={level} onLevel={setLevel} onToggle={(id) => flip([id])} onAll={() => flip(openItems(desk.shown).map((item) => item.id))} onSubmit={submit} />
  );
};
