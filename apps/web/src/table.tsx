import type { NavEntry, WebRoute } from "@ibbun/slice";
import { Rail, SessionCountSlot, SessionTitleSlot, type Home, type RailPlace, type Waiting } from "@ibbun/ui";
import { useCallback, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Link, matchPath } from "react-router";
import { entryAt, sessionAt, type Who } from "./places.ts";

const RAIL = [
  { href: "/", ja: "今日", name: "Today", holds: [] },
  { href: "/learn", ja: "習う", name: "Learn", holds: ["/learn"] },
  { href: "/reading", ja: "読む", name: "Read", holds: ["/reading"] },
  { href: "/browse", ja: "札箱", name: "Cards", holds: ["/browse", "/placement", "/level", "/cram"] },
] as const;

export const roomAt = (pathname: string): string | undefined => RAIL.find(({ href, holds }) => pathname === href || holds.some((path) => `${pathname}/`.startsWith(`${path}/`)))?.name;

export const leftFrom = (pathname: string) => (pathname === "/login" ? "Log in" : roomAt(pathname));

export const picksOwnLevel = (pathname: string) => roomAt(pathname) === "Cards";

export const railPlaces = (nav: NavEntry[], counts: Waiting, pathname: string): RailPlace[] =>
  RAIL.filter(({ href }) => nav.some((entry) => entry.path === href)).map(({ href, ja, name }) => ({ href, ja, name, count: counts[href], current: name === roomAt(pathname) }));

const RouterLink = ({ href, ...rest }: ComponentProps<"a"> & { href: string }) => <Link to={href} {...rest} />;

export const TableRail = ({ nav, counts, at }: { nav: NavEntry[]; counts: Waiting; at: string }) => <Rail places={railPlaces(nav, counts, at)} link={RouterLink} />;

export const TableTitle = ({ count = 0 }: { count?: number }) => (
  <h1 className="session-name">
    {count === 0 ? "Today" : <><b>{count}</b> due</>}
  </h1>
);

export const SessionName = ({ session }: { session: NavEntry }) => (
  <div className="session-name">
    <span className="jp" lang="ja" aria-hidden>
      {session.glyph}
    </span>
    <span className="session-label">{session.label}</span>
    <SessionTitleSlot />
    <SessionCountSlot />
  </div>
);

const inKaruta = (routes: WebRoute[], pathname: string, entry: NavEntry | undefined) =>
  [{ look: pathname === "/" ? "karuta" : undefined }, entry, routes.find(({ path }) => matchPath(path, pathname))].some((at) => at?.look === "karuta");

type At = { nav: NavEntry[]; routes: WebRoute[]; who: Who; pathname: string; visit: string; beside: ReactNode };

export const useTable = ({ nav, routes, who, pathname, visit, beside }: At) => {
  const [begun, setBegun] = useState<{ visit: string; path: string }>();
  const [counts, setCounts] = useState<Waiting>({});
  const atTable = pathname === "/" && who.state === "in";
  const session = sessionAt(nav, who.state === "in" && begun?.visit === visit ? begun.path : pathname);
  const resting = atTable && !session;
  const place = entryAt(nav, pathname);
  const karuta = inKaruta(routes, pathname, session ?? place);
  const begin = useCallback((path: string) => setBegun({ visit, path }), [visit]);
  const waiting = useCallback((more: Waiting) => setCounts((now) => ({ ...now, ...more })), []);
  const home = useMemo<Home>(() => ({ resting, beside: resting ? beside : null, begin, waiting }), [resting, beside, begin, waiting]);
  return { session, resting, karuta, place, counts, home };
};
