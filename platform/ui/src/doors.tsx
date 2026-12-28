import { useEffect, useRef, useState } from "react";

export const SHUT_MS = 230;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const needsDoors = (from: string | undefined, to: string | undefined) => from !== undefined && to !== undefined && from !== to && !still();

export const usePassage = <T,>(at: T, room: string | undefined, from = room): { shown: T; shut: boolean } => {
  const [here, setHere] = useState({ at, room: from });
  const [shut, setShut] = useState(false);
  const wanted = useRef({ at, room: from });
  useEffect(() => {
    wanted.current = { at, room: from };
  });
  if (!shut && at !== here.at) {
    if (needsDoors(here.room, room)) setShut(true);
    else setHere({ at, room: from });
  }
  useEffect(() => {
    if (!shut) return;
    const open = setTimeout(() => {
      setHere(wanted.current);
      setShut(false);
    }, SHUT_MS);
    return () => clearTimeout(open);
  }, [shut]);
  return { shown: here.at, shut };
};

export const Doors = ({ shut }: { shut: boolean }) => (
  <div className="doors" data-shut={shut || undefined} aria-hidden="true">
    <span />
    <span />
  </div>
);
