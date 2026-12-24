// PROTOTYPE, throwaway. Question: what should Today put first?
// Three variants of Today plus the current one, switchable via ?variant=, on the existing / route. ?day= swaps in sample days.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import type { Today } from "../../contract.ts";
import { TodayHero } from "../today.tsx";
import { PrototypeSwitcher } from "./Switcher.tsx";
import type { Prompt, VariantProps } from "./shared.tsx";
import { VariantA } from "./VariantA.tsx";
import { VariantB } from "./VariantB.tsx";
import { VariantC } from "./VariantC.tsx";
import "./prototype.css";

const Now = ({ today }: VariantProps) => <TodayHero today={today} hour={new Date().getHours()} />;

const VARIANTS = {
  now: { name: "Today as it is", note: "", component: Now },
  A: { name: "Day in order", note: "", component: VariantA },
  B: { name: "First sentence", note: "Answers here are not saved", component: VariantB },
  C: { name: "Week's tide", note: "Days after today are sample numbers", component: VariantC },
};
type Key = keyof typeof VARIANTS;
const KEYS = Object.keys(VARIANTS) as Key[];

const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const DAYS: Record<string, { name: string; of: (t: Today) => Today }> = {
  real: { name: "Your data", of: (t) => t },
  busy: { name: "Reviews and a text", of: (t) => ({ ...t, due: 24, nextDue: null, streakDays: 6, unread: { next: { id: "sample", episode: 3, title: "雨の日の約束" }, more: 1 } }) },
  clear: { name: "Nothing due", of: (t) => ({ ...t, due: 0, nextDue: inHours(5.2), unread: { next: null, more: 0 } }) },
  first: { name: "First day", of: (t) => ({ ...t, due: 0, nextDue: null, streakDays: 0, unread: { next: null, more: 0 }, levels: t.levels.map((l) => ({ ...l, known: 0 })) }) },
};

export const TodayPrototype = ({ today }: { today: Today }) => {
  const [params, setParams] = useSearchParams();
  const asked = params.get("variant") as Key;
  const variant: Key = KEYS.includes(asked) ? asked : "now";
  const day = params.get("day") ?? "real";
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  useEffect(() => {
    fetch("/api/reviews/due").then((r) => r.json()).then((d) => setPrompts(d.reviews ?? []), () => {});
  }, []);
  useEffect(() => {
    document.documentElement.dataset.proto = variant;
    return () => void delete document.documentElement.dataset.proto;
  }, [variant]);
  const set = (key: string, value: string) =>
    setParams((p) => { p.set(key, value); return p; }, { replace: true });
  const { component: Variant, name, note } = VARIANTS[variant];
  return (
    <>
      <Variant key={`${variant}-${day}`} today={(DAYS[day] ?? DAYS.real)!.of(today)} prompts={prompts} />
      <PrototypeSwitcher keys={KEYS} current={variant} name={name} note={note} onPick={(k) => set("variant", k)} days={Object.entries(DAYS).map(([key, d]) => [key, d.name])} day={day} onDay={(d) => set("day", d)} />
    </>
  );
};
