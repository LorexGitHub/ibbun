import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Answered } from "./answering.ts";

const TURN_MS = 420;
const LEAVE_MS = 210;
const TO_GAP: KeyframeAnimationOptions = { duration: 540, easing: "cubic-bezier(0.65, 0, 0.2, 1)", fill: "both" };
const TO_TRAY: KeyframeAnimationOptions = { duration: 620, easing: "cubic-bezier(0.22, 0.9, 0.24, 1)" };

export type Lifted = { id: string; box: DOMRect };

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const middle = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

const between = (one: DOMRect, other: DOMRect) => {
  const [from, to] = [middle(one), middle(other)];
  return { x: to.x - from.x, y: to.y - from.y };
};

export const pathToGap = (card: DOMRect, gap: DOMRect): Keyframe[] => {
  const { x, y } = between(card, gap);
  return [
    { transform: "none", opacity: 1 },
    { offset: 0.36, transform: `translate(${x * 0.1}px, ${y * 0.05 - 42}px) scale(1.1)`, opacity: 1 },
    { transform: `translate(${x}px, ${y}px) scale(${gap.height / card.height})`, opacity: 0.1 },
  ];
};

export const pathToTray = (card: DOMRect, place: DOMRect): Keyframe[] => {
  const { x, y } = between(place, card);
  const scale = card.width / place.width;
  const lift = Math.min(80, Math.max(20, card.top - 10));
  return [
    { transform: `translate(${x}px, ${y}px) scale(${scale})` },
    { offset: 0.32, transform: `translate(${x * 0.88}px, ${y - lift}px) scale(${scale + (1 - scale) * 0.22})` },
    { transform: "none" },
  ];
};

const launch = (screen: Element, delay: number): Animation | undefined => {
  const card = screen.querySelector("[data-asked]")!;
  const from = card.getBoundingClientRect();
  if (from.height === 0 || still()) return undefined;
  return card.animate(pathToGap(from, screen.querySelector(".gap")!.getBoundingClientRect()), { ...TO_GAP, delay });
};

export const useFlight = (answered: Answered | null, typed: boolean) => {
  const screen = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  const passed = answered?.passed;
  useLayoutEffect(() => {
    if (!passed) return;
    const flight = launch(screen.current!, typed ? TURN_MS : 0);
    if (flight) flight.onfinish = () => setLanded(true);
    else setLanded(true);
  }, [passed]);
  return { screen, landed, filled: landed || passed === false };
};

export const useLeaving = (onGone: () => void) => {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const gone = setTimeout(onGone, LEAVE_MS);
    return () => clearTimeout(gone);
  }, [leaving]);
  return { leaving, leave: () => (still() ? onGone() : setLeaving(true)) };
};

export const useLanding = (ref: RefObject<HTMLElement | null>, id: string, lifted: RefObject<Lifted | null>) => {
  useLayoutEffect(() => {
    const from = lifted.current;
    if (from?.id !== id) return;
    lifted.current = null;
    const to = ref.current!.getBoundingClientRect();
    if (to.width === 0 || still()) return;
    ref.current!.animate(pathToTray(from.box, to), TO_TRAY);
  }, []);
};
