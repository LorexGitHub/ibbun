import type { NavEntry } from "@ibbun/slice";
import { language, LanguageSwitch, Rail, SessionCountSlot, SessionTitleSlot, type Home, type RailPlace, type Waiting } from "@ibbun/ui";
import { useCallback, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Link } from "react-router";
import { entryAt, nameOf, sessionAt, type Who } from "./places.ts";
import { rich, t } from "./words.ts";

const RAIL = [
  { href: "/", ja: "今日", name: "Today", holds: [] },
  { href: "/learn", ja: "習う", name: "Learn", holds: ["/learn"] },
  { href: "/reading", ja: "読む", name: "Read", holds: ["/reading"] },
  { href: "/browse", ja: "札箱", name: "Cards", holds: ["/browse", "/placement", "/level", "/cram"] },
] as const;

export const roomAt = (pathname: string): string | undefined => RAIL.find(({ href, holds }) => pathname === href || holds.some((path) => `${pathname}/`.startsWith(`${path}/`)))?.name;

export const leftFrom = (pathname: string) => (pathname === "/login" ? "Log in" : roomAt(pathname));

export const picksOwnLevel = (pathname: string) => ["Cards", "Read"].includes(roomAt(pathname) ?? "");

export const railPlaces = (nav: NavEntry[], counts: Waiting, pathname: string): RailPlace[] =>
  RAIL.filter(({ href }) => nav.some((entry) => entry.path === href)).map(({ href, ja, name }) => ({ href, ja, name: language() === "ja" ? ja : name, count: counts[href], current: name === roomAt(pathname) }));

const RouterLink = ({ href, ...rest }: ComponentProps<"a"> & { href: string }) => <Link to={href} {...rest} />;

export const TableRail = ({ nav, counts, at, foot }: { nav: NavEntry[]; counts: Waiting; at: string; foot: ReactNode }) => <Rail places={railPlaces(nav, counts, at)} link={RouterLink} foot={<><LanguageSwitch />{foot}</>} />;

export const TableTitle = ({ count = 0 }: { count?: number }) => (
  <h1 className="session-name">
    {count === 0 ? t("Today") : rich("{count} due", { count: <b>{count}</b> })}
  </h1>
);

export const SessionName = ({ session }: { session: NavEntry }) => (
  <div className="session-name">
    <span className="jp" lang="ja" aria-hidden>
      {session.glyph}
    </span>
    <span className="session-label">{nameOf(session)}</span>
    <SessionTitleSlot />
    <SessionCountSlot />
  </div>
);

type At = { nav: NavEntry[]; who: Who; pathname: string; visit: string; beside: ReactNode };

export const useTable = ({ nav, who, pathname, visit, beside }: At) => {
  const [begun, setBegun] = useState<{ visit: string; path: string }>();
  const [counts, setCounts] = useState<Waiting>({});
  const atTable = pathname === "/" && who.state === "in";
  const session = sessionAt(nav, who.state === "in" && begun?.visit === visit ? begun.path : pathname);
  const resting = atTable && !session;
  const place = entryAt(nav, pathname);
  const begin = useCallback((path: string) => setBegun({ visit, path }), [visit]);
  const waiting = useCallback((more: Waiting) => setCounts((now) => ({ ...now, ...more })), []);
  const home = useMemo<Home>(() => ({ resting, beside: resting ? beside : null, begin, waiting }), [resting, beside, begin, waiting]);
  return { session, resting, place, counts, home };
};
