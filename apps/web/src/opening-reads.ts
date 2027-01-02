import { useEffect } from "react";
import { matchRoutes, type Location } from "react-router";
import type { Shell } from "./slices.ts";

const HOME_SLOTS = ["home", "home-beside"];

export const openingReads = ({ routes, widgets }: Shell, { pathname, search }: Pick<Location, "pathname" | "search">): string[] => {
  if (pathname === "/") return widgets.flatMap(({ slot, reads }) => (HOME_SLOTS.includes(slot) ? (reads?.({ search, params: {} }) ?? []) : []));
  const match = matchRoutes(routes.map(({ path, reads }) => ({ path, handle: reads })), pathname)?.at(-1);
  return match?.route.handle?.({ search, params: match.params }) ?? [];
};

type Passage = { shell: Shell; asked: Location; shown: Location; loggedIn: boolean; start: ((paths: string[]) => void) | undefined };

export const useReadAhead = ({ shell, asked, shown, loggedIn, start }: Passage) =>
  useEffect(() => {
    // why: with no doors to wait for, the screen is already up and has started its own reads
    if (asked !== shown && loggedIn) start?.(openingReads(shell, asked));
  }, [asked]);
