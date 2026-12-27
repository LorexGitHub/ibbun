import { useLayoutEffect, type RefObject } from "react";

export type Flying = { id: string; pattern: string; down: boolean };
type Left = Flying & { box: DOMRect; at: number };

const FRESH_MS = 3_000;
const FLIGHT: KeyframeAnimationOptions = { duration: 620, easing: "cubic-bezier(0.22, 0.9, 0.24, 1)" };

let left: Left | undefined;

const inTheAir = (id: string) => (left?.id === id && performance.now() - left.at < FRESH_MS ? left : undefined);

export const leave = (card: Flying, from: Element) => {
  left = { ...card, box: from.getBoundingClientRect(), at: performance.now() };
};

export const carried = (id: string): Flying | undefined => inTheAir(id);

const middle = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

export const path = (from: DOMRect, to: DOMRect, turned: boolean): Keyframe[] => {
  const [a, b] = [middle(from), middle(to)];
  const [x, y, scale] = [a.x - b.x, a.y - b.y, from.width / to.width];
  const lift = Math.min(80, Math.max(20, from.top - 10));
  const turn = turned ? 180 : 0;
  return [
    { transform: `perspective(1400px) translate(${x}px, ${y}px) scale(${scale}) rotateY(${turn}deg)` },
    { offset: 0.32, transform: `perspective(1400px) translate(${x * 0.88}px, ${y - lift}px) scale(${scale + (1 - scale) * 0.22}) rotateY(${turn * 0.8}deg)` },
    { transform: "perspective(1400px) translate(0px, 0px) scale(1) rotateY(0deg)" },
  ];
};

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const useLanding = (ref: RefObject<HTMLElement | null>, id: string, down: boolean) => {
  useLayoutEffect(() => {
    const from = inTheAir(id);
    const card = ref.current;
    if (!from || !card) return;
    left = undefined;
    card.scrollIntoView?.({ block: "nearest" });
    const to = card.getBoundingClientRect();
    if (still() || to.width === 0) return;
    card.animate?.(path(from.box, to, from.down !== down), FLIGHT);
  }, [ref, id, down]);
};
