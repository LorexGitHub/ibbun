import { useLayoutEffect, type RefObject } from "react";

export type Lifted = { id: string; box: DOMRect };

const EASE = "cubic-bezier(0.22, 0.9, 0.24, 1)";
const SWEEP_STEPS = 14;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const inSight = (card: Element) => {
  const { top, bottom } = card.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
};

export const sweepAway = async (cards: Element[]) => {
  if (still()) return;
  const swept = cards.filter(inSight).map((card, n) =>
    card.animate({ opacity: [1, 0], transform: ["none", "translateY(-60px) rotate(6deg)"] }, { duration: 300, delay: Math.min(n, SWEEP_STEPS) * 30, easing: EASE, fill: "both" }),
  );
  await Promise.allSettled(swept.map((one) => one.finished));
};

export const flight = (from: DOMRect, to: DOMRect): Keyframe[] => {
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  const scale = from.width / to.width;
  const lift = Math.min(80, Math.max(20, from.top - 10));
  return [
    { transform: `translate(${x}px, ${y}px) scale(${scale})` },
    { offset: 0.32, transform: `translate(${x * 0.88}px, ${y - lift}px) scale(${scale + (1 - scale) * 0.22})` },
    { transform: "none" },
  ];
};

export const useLanding = (ref: RefObject<HTMLElement | null>, id: string, lifted: RefObject<Lifted | null>) => {
  useLayoutEffect(() => {
    const from = lifted.current;
    if (from?.id !== id) return;
    lifted.current = null;
    const to = ref.current!.getBoundingClientRect();
    if (still() || to.width === 0) return;
    ref.current!.animate(flight(from.box, to), { duration: 620, easing: EASE });
  }, [ref, id, lifted]);
};
