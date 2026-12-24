import type { CurrentLearner } from "@ibbun/learner/client";
import type { NavEntry, Place } from "@ibbun/slice";
import { inDockOrder } from "@ibbun/ui";
import { matchPath } from "react-router";

export type Who = { state: "loading" } | { state: "out" } | { state: "in"; learner: CurrentLearner };

export const PLACES: Record<Place, { heading: string; onWelcome: boolean; byLevel: boolean }> = {
  home: { heading: "Today", onWelcome: false, byLevel: false },
  study: { heading: "Study", onWelcome: true, byLevel: true },
  practice: { heading: "Practice", onWelcome: true, byLevel: true },
  library: { heading: "Library", onWelcome: true, byLevel: false },
  account: { heading: "Account", onWelcome: false, byLevel: false },
  supervisor: { heading: "Supervisor", onWelcome: false, byLevel: false },
};

export const LEVELS = [
  { name: "N5", numeral: "五" },
  { name: "N4", numeral: "四" },
  { name: "N3", numeral: "三" },
  { name: "N2", numeral: "二" },
  { name: "N1", numeral: "一" },
] as const;
export type Level = (typeof LEVELS)[number];

const ORDER = Object.keys(PLACES) as Place[];

const rankOf = (n: NavEntry) => n.rank ?? Number.MAX_SAFE_INTEGER;

const byPlace = (a: NavEntry, b: NavEntry) => ORDER.indexOf(a.place) - ORDER.indexOf(b.place) || rankOf(a) - rankOf(b);

export const visibleTo = (nav: NavEntry[], who: Who): NavEntry[] =>
  nav
    .filter((n) => n.place !== "supervisor" || (who.state === "in" && who.learner.role === "supervisor"))
    .sort(byPlace);

export const dockEntries = (nav: NavEntry[]) => inDockOrder(nav);

export const welcomeEntries = (nav: NavEntry[]) => nav.filter((n) => PLACES[n.place].onWelcome);

export const entriesAt = (nav: NavEntry[], place: Place) => nav.filter((n) => n.place === place);

export const groups = (nav: NavEntry[]) =>
  ORDER.map((place) => ({ place, heading: PLACES[place].heading, entries: entriesAt(nav, place) })).filter((g) => g.entries.length > 0);

const under = (path: string, pathname: string) => pathname === path || pathname.startsWith(`${path}/`);

export const entryAt = (nav: NavEntry[], pathname: string): NavEntry | undefined => nav.find((n) => under(n.path, pathname));

const inSession = ({ path, session }: NavEntry, pathname: string) =>
  Array.isArray(session) ? session.some((screen) => matchPath(screen, pathname)) : session === true && under(path, pathname);

export const sessionAt = (nav: NavEntry[], pathname: string): NavEntry | undefined => nav.find((n) => inSession(n, pathname));

const slug = (level: Level) => level.name.toLowerCase();

export const levelPath = (level: Level) => `/level/${slug(level)}`;

export const levelAt = (pathname: string): Level | undefined => LEVELS.find((l) => under(levelPath(l), pathname));

export const doorPath = (entry: NavEntry, level?: Level) =>
  level && PLACES[entry.place].byLevel ? `${entry.path}?level=${slug(level)}` : entry.path;

export const takesLevel = (nav: NavEntry[], pathname: string) => nav.some((n) => n.path !== "/" && PLACES[n.place].byLevel && under(n.path, pathname));
