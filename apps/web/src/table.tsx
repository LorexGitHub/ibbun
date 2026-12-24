import type { NavEntry } from "@ibbun/slice";
import { Rail, SessionCountSlot, type Home, type RailPlace, type Waiting } from "@ibbun/ui";
import { useCallback, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Link } from "react-router";
import { sessionAt, type Who } from "./places.ts";

const RAIL = [
  { href: "/", ja: "今日", name: "Today" },
  { href: "/learn", ja: "習う", name: "Learn" },
  { href: "/reading", ja: "読む", name: "Read" },
  { href: "/browse", ja: "札箱", name: "Cards" },
] as const;

export const railPlaces = (nav: NavEntry[], counts: Waiting): RailPlace[] =>
  RAIL.filter(({ href }) => nav.some((entry) => entry.path === href)).map((place) => ({ ...place, count: counts[place.href], current: place.href === "/" }));

const RouterLink = ({ href, ...rest }: ComponentProps<"a"> & { href: string }) => <Link to={href} {...rest} />;

export const TableRail = ({ nav, counts }: { nav: NavEntry[]; counts: Waiting }) => <Rail places={railPlaces(nav, counts)} link={RouterLink} />;

export const TableTitle = ({ count = 0 }: { count?: number }) => (
  <h1 className="session-name">
    {count === 0 ? "Today" : <><b>{count}</b> {count === 1 ? "card" : "cards"} to take</>}
  </h1>
);

export const SessionName = ({ session }: { session: NavEntry }) => (
  <span className="session-name">
    <span className="jp" lang="ja" aria-hidden>
      {session.glyph}
    </span>
    {session.label}
    <SessionCountSlot />
  </span>
);

type At = { nav: NavEntry[]; who: Who; pathname: string; visit: string; beside: ReactNode };

export const useTable = ({ nav, who, pathname, visit, beside }: At) => {
  const [begun, setBegun] = useState<{ visit: string; path: string }>();
  const [counts, setCounts] = useState<Waiting>({});
  const atTable = pathname === "/" && who.state === "in";
  const session = sessionAt(nav, atTable && begun?.visit === visit ? begun.path : pathname);
  const resting = atTable && !session;
  const begin = useCallback((path: string) => setBegun({ visit, path }), [visit]);
  const waiting = useCallback((more: Waiting) => setCounts((now) => ({ ...now, ...more })), []);
  const home = useMemo<Home>(() => ({ resting, beside: resting ? beside : null, begin, waiting }), [resting, beside, begin, waiting]);
  return { session, resting, counts, home };
};
