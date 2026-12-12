import { useCallback, useEffect, useRef, useState } from "react";
import { useLevelFilter } from "@ibbun/ui";
import { PlacementList, PlacementResult, type JlptLevel } from "../contract.ts";
import { PlacementView } from "./PlacementView.tsx";

const flipped = (ticked: ReadonlySet<string>, ids: string[]): ReadonlySet<string> => {
  const next = new Set(ticked);
  const all = ids.every((id) => next.has(id));
  for (const id of ids) all ? next.delete(id) : next.add(id);
  return next;
};

const fetchList = async (level: JlptLevel): Promise<PlacementList | string> => {
  const res = await fetch(`/api/placement/${level}`);
  const parsed = res.ok ? PlacementList.safeParse(await res.json()) : null;
  if (parsed?.success) return parsed.data;
  return res.status === 401 ? "Log in to use Placement." : "Placement could not load this level.";
};

const saveTicks = async (level: JlptLevel, studyItemIds: string[]): Promise<number | null> => {
  const res = await fetch(`/api/placement/${level}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ studyItemIds }),
  });
  const result = res.ok ? PlacementResult.safeParse(await res.json()) : null;
  return result?.success ? result.data.recorded : null;
};

export const PlacementScreen = () => {
  const filter = useLevelFilter();
  const [picked, setLevel] = useState<JlptLevel>("N5");
  const level = filter || picked;
  const [list, setList] = useState<PlacementList | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>();
  const current = useRef(level);
  current.current = level;

  const load = useCallback(async (l: JlptLevel) => {
    const result = await fetchList(l);
    if (l !== current.current) return;
    if (typeof result === "string") setMessage(result);
    else setList(result);
  }, []);

  useEffect(() => {
    setList(null);
    setTicked(new Set());
    setMessage(null);
    setSaving(false);
    void load(level);
  }, [level, load]);

  const toggle = (id: string) => setTicked((prev) => flipped(prev, [id]));
  const tickAll = () => setTicked((prev) => flipped(prev, list!.items.filter((item) => !item.known).map((item) => item.id)));

  const submit = async () => {
    const saved = level;
    setSaving(true);
    const recorded = await saveTicks(saved, [...ticked]);
    if (saved !== current.current) return;
    setSaving(false);
    if (recorded === null) return setMessage("Placement could not save your ticks.");
    setTicked(new Set());
    setMessage(`${recorded} marked as Known.`);
    await load(level);
  };

  return (
    <PlacementView level={level} list={list} ticked={ticked} message={message} saving={saving} onLevel={filter ? undefined : setLevel} onToggle={toggle} onAll={tickAll} onSubmit={submit} />
  );
};
