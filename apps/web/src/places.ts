import type { CurrentLearner } from "@ibbun/learner/client";
import type { NavEntry, Place } from "@ibbun/slice";
import { language } from "@ibbun/ui";
import { matchPath } from "react-router";
import { DOORS } from "./trial/use-trial-shell.ts";
import { t } from "./words.ts";

export type Who = { state: "loading" } | { state: "out" } | { state: "in"; learner: CurrentLearner };

export const atDoor = (pathname: string, who: Who) => DOORS.includes(pathname) || (pathname === "/" && who.state === "out");

export const PLACES = {
  home: { heading: "Today", byLevel: false },
  study: { heading: "Study", byLevel: true },
  practice: { heading: "Practice", byLevel: true },
  library: { heading: "Library", byLevel: false },
  account: { heading: "Account", byLevel: false },
  supervisor: { heading: "Supervisor", byLevel: false },
} as const satisfies Record<Place, { heading: string; byLevel: boolean }>;

const ORDER = Object.keys(PLACES) as Place[];

const rankOf = (n: NavEntry) => n.rank ?? Number.MAX_SAFE_INTEGER;

const byPlace = (a: NavEntry, b: NavEntry) => ORDER.indexOf(a.place) - ORDER.indexOf(b.place) || rankOf(a) - rankOf(b);

export const visibleTo = (nav: NavEntry[], who: Who): NavEntry[] =>
  nav
    .filter((n) => n.place !== "supervisor" || (who.state === "in" && who.learner.role === "supervisor"))
    .sort(byPlace);

export const entriesAt = (nav: NavEntry[], place: Place) => nav.filter((n) => n.place === place);

export const groups = (nav: NavEntry[]) =>
  ORDER.map((place) => ({ place, heading: t(PLACES[place].heading), entries: entriesAt(nav, place) })).filter((g) => g.entries.length > 0);

export const namesOf = ({ label, blurb, ja }: NavEntry) => (language() === "ja" && ja ? ja : { label, blurb });

const under = (path: string, pathname: string) => pathname === path || pathname.startsWith(`${path}/`);

export const entryAt = (nav: NavEntry[], pathname: string): NavEntry | undefined => nav.find((n) => under(n.path, pathname));

const inSession = ({ path, session }: NavEntry, pathname: string) =>
  Array.isArray(session) ? session.some((screen) => matchPath(screen, pathname)) : session === true && under(path, pathname);

export const sessionAt = (nav: NavEntry[], pathname: string): NavEntry | undefined => nav.find((n) => inSession(n, pathname));

export const takesLevel = (nav: NavEntry[], pathname: string) => nav.some((n) => n.path !== "/" && PLACES[n.place].byLevel && under(n.path, pathname));
