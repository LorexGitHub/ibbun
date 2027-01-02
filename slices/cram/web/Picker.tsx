import { useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "react-router";
import { glossOf } from "@ibbun/content-graph/pattern";
import { JLPT_LEVELS, type JlptLevel } from "@ibbun/shared";
import { Button, GrabCard, Input, Loading, TableScreen, useLevelFilter } from "@ibbun/ui";
import { MAX_QUERY_LENGTH, type CramItem, type CramMastery, type ItemQuery } from "../contract.ts";
import type { Choice } from "./choice.ts";
import type { CramClient } from "./client.ts";
import { useLanding, type Lifted } from "./flight.ts";
import { message, t } from "./words.ts";

const MASTERIES = [
  { value: "", label: "Any Mastery" },
  { value: "new", label: "New" },
  { value: "learning", label: "Learning" },
  { value: "young", label: "Young" },
  { value: "mature", label: "Mature" },
  { value: "relearning", label: "Relearning" },
] as const satisfies readonly { value: CramMastery | ""; label: string }[];

type Filter = { level: JlptLevel; mastery: CramMastery | ""; search: string };

const isSearch = ({ search }: Filter) => search.trim() !== "";

export const queryFor = (filter: Filter): ItemQuery => ({
  ...(isSearch(filter) ? { q: filter.search.trim() } : { level: filter.level }),
  mastery: filter.mastery || undefined,
});

const Levels = ({ level, onLevel }: { level: JlptLevel; onLevel: (level: JlptLevel) => void }) => (
  <div role="group" aria-label={t("JLPT Level")} className="cram-levels">
    {JLPT_LEVELS.map((l) => (
      <button key={l} type="button" aria-pressed={l === level} onClick={() => onLevel(l)}>
        {l}
      </button>
    ))}
  </div>
);

const Filters = ({ filter, onFilter }: { filter: Filter; onFilter: (change: Partial<Filter>) => void }) => (
  <>
    {!isSearch(filter) && <Levels level={filter.level} onLevel={(level) => onFilter({ level })} />}
    <div role="search" className="cram-filters">
      <Input type="search" aria-label={t("Search")} placeholder={t("Pattern or meaning")} maxLength={MAX_QUERY_LENGTH} value={filter.search} onChange={(e) => onFilter({ search: e.target.value })} />
      <select className="cram-mastery" aria-label={t("Mastery")} value={filter.mastery} onChange={(e) => onFilter({ mastery: MASTERIES[e.target.selectedIndex]!.value })}>
        {MASTERIES.map(({ value, label }) => (
          <option key={value} value={value}>
            {t(label)}
          </option>
        ))}
      </select>
    </div>
  </>
);

type Chosen = ReadonlyMap<string, Choice>;

const useChosen = (before: Choice[]) => {
  const [chosen, setChosen] = useState<Chosen>(() => new Map(before.map((c) => [c.id, c])));
  return {
    chosen,
    toggle: ({ id, pattern }: CramItem) =>
      setChosen((now) => {
        const next = new Map(now);
        if (!next.delete(id)) next.set(id, { id, pattern });
        return next;
      }),
    add: (items: CramItem[]) => setChosen((now) => new Map([...now, ...items.map(({ id, pattern }): [string, Choice] => [id, { id, pattern }])])),
    clear: () => setChosen(new Map()),
  };
};

const DEALT_IN_TURN = 14;

const Pick = ({ item, place, chosen, onPick }: { item: CramItem; place: number; chosen: boolean; onPick: (box: DOMRect) => void }) => (
  <li style={{ animationDelay: `${80 + Math.min(place, DEALT_IN_TURN) * 26}ms` }}>
    <button type="button" className="cram-pick" aria-pressed={chosen} onClick={(e) => onPick(e.currentTarget.querySelector(".cram-pick-card")!.getBoundingClientRect())}>
      <span className="cram-pick-card" aria-hidden="true">
        <GrabCard pattern={item.pattern} />
      </span>
      <span lang="ja" className="visually-hidden">{item.label}</span> {item.meaning && <small title={item.meaning}>{glossOf(item.meaning)}</small>}
    </button>
  </li>
);

const TRAY = 8;

const Mini = ({ id, pattern, lifted }: { id: string; pattern: string; lifted: RefObject<Lifted | null> }) => {
  const card = useRef<HTMLSpanElement>(null);
  useLanding(card, id, lifted);
  return (
    <span ref={card}>
      <GrabCard pattern={pattern} />
    </span>
  );
};

const Dock = ({ chosen, lifted, onStart }: { chosen: Chosen; lifted: RefObject<Lifted | null>; onStart: () => void }) => (
  <div className="cram-dock">
    {chosen.size > 0 && (
      <div className="cram-tray" aria-hidden="true">
        {[...chosen.values()].slice(-TRAY).map(({ id, pattern }) => pattern && <Mini key={id} id={id} pattern={pattern} lifted={lifted} />)}
      </div>
    )}
    <p role="status">{chosen.size > 0 ? t("{n} chosen", { n: chosen.size }) : t("Nothing chosen yet")}</p>
    <Button variant="primary" hotkey="Enter" disabled={chosen.size === 0} onClick={onStart}>
      {t("Practise")}
    </Button>
  </div>
);

const nothingAt = (filter: Filter) => {
  if (isSearch(filter)) return t("No card matches “{search}”.", { search: filter.search.trim() });
  return filter.mastery ? t("No {mastery} cards at {level}.", { mastery: t(MASTERIES.find((m) => m.value === filter.mastery)!.label), level: filter.level }) : t("No cards at {level} yet.", { level: filter.level });
};

const useItems = (client: CramClient, filter: Filter) => {
  const [shown, setShown] = useState<CramItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void client.items(queryFor(filter)).then((result) => {
      if (!current) return;
      setError(result.ok ? null : result.message);
      setShown(result.ok ? result.data : null);
    });
    return () => {
      current = false;
    };
  }, [client, filter]);
  return { shown, error };
};

const useFilter = () => {
  const inAddress = useLevelFilter();
  const [filter, setFilter] = useState<Filter>({ level: inAddress || "N5", mastery: "", search: "" });
  useEffect(() => {
    if (inAddress) setFilter((now) => ({ ...now, level: inAddress }));
  }, [inAddress]);
  return [filter, (change: Partial<Filter>) => setFilter((now) => ({ ...now, ...change }))] as const;
};

const Shelf = ({ shown, filter, chosen, onPick }: { shown: CramItem[]; filter: Filter; chosen: Chosen; onPick: (item: CramItem, box: DOMRect) => void }) =>
  shown.length === 0 ? (
    <p>{nothingAt(filter)}</p>
  ) : (
    <ul className="cram-shelf" aria-label={t("Cards to choose")}>
      {shown.map((item, place) => (
        <Pick key={item.id} item={item} place={place} chosen={chosen.has(item.id)} onPick={(box) => onPick(item, box)} />
      ))}
    </ul>
  );

type PickerProps = { client: CramClient; problem: string | null; before: Choice[]; onStart: (items: Choice[]) => void };

export const Picker = ({ client, problem, before, onStart }: PickerProps) => {
  const [filter, onFilter] = useFilter();
  const { shown, error } = useItems(client, filter);
  const { chosen, toggle, add, clear } = useChosen(before);
  const lifted = useRef<Lifted | null>(null);
  const pick = (item: CramItem, box: DOMRect) => {
    lifted.current = chosen.has(item.id) ? null : { id: item.id, box };
    toggle(item);
  };

  return (
    <TableScreen panel={<Dock chosen={chosen} lifted={lifted} onStart={() => onStart([...chosen.values()])} />}>
      <section aria-labelledby="cram-title" className="cram">
        <header>
          <h1 id="cram-title">{t("Cram")}</h1>
          <Link to="/browse">{t("Back to your cards")}</Link>
        </header>
        {problem && <p role="alert">{message(problem)}</p>}
        <div className="cram-tools">
          <Filters filter={filter} onFilter={onFilter} />
          <div className="cram-all">
            <Button disabled={!shown?.length} onClick={() => add(shown!)}>
              {t("Choose all")}
            </Button>
            <Button disabled={chosen.size === 0} onClick={clear}>
              {t("Clear")}
            </Button>
          </div>
        </div>
        {error && <p role="alert">{message(error)}</p>}
        {!shown && !error && <Loading />}
        {shown && <Shelf shown={shown} filter={filter} chosen={chosen} onPick={pick} />}
      </section>
    </TableScreen>
  );
};
