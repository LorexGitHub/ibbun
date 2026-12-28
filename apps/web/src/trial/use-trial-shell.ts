import type { Trial } from "@ibbun/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

export type TrialPort = { open: () => Promise<void>; leave: (path: string) => void };

export const DOORS = ["/signup", "/login", "/forgot-password", "/reset-password"];

const NO_TRIAL: TrialPort = {
  open: async () => {
    throw new Error("This page has no trial.");
  },
  leave: () => {},
};

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;

const linkAt = ({ target }: MouseEvent) => (target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null);

export const inAppPath = (event: MouseEvent, origin: string): string | null => {
  const link = linkAt(event);
  if (!link || !isPlainClick(event) || link.target || link.hasAttribute("download")) return null;
  const { origin: to, pathname, search, hash } = new URL(link.href);
  return to === origin && !DOORS.includes(pathname) ? pathname + search + hash : null;
};

export const useTrialShell = (port: TrialPort = NO_TRIAL): { trial: Trial; visit: number | undefined; end: (() => void) | undefined } => {
  const { pathname, search, key } = useLocation();
  const navigate = useNavigate();
  const opened = useRef(false);
  const [active, setActive] = useState(false);
  const [visit, setVisit] = useState<number>();

  useEffect(() => {
    if (!opened.current) return;
    if (!DOORS.includes(pathname)) setActive(true);
    else if (active) port.leave(pathname + search);
  }, [key]);

  // why: plain links reload the page, and a reload ends the trial; a new visit remounts the screen as a reload would
  useEffect(() => {
    if (!active) return;
    const onClick = (event: MouseEvent) => {
      const path = inAppPath(event, location.origin);
      if (path === null) return;
      event.preventDefault();
      setVisit(event.timeStamp);
      navigate(path);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [active, navigate]);

  const trial = useMemo(
    () => ({
      active,
      start: async () => {
        await port.open();
        opened.current = true;
        navigate("/");
      },
    }),
    [active, navigate, port],
  );
  return { trial, visit, end: active ? () => port.leave("/") : undefined };
};
