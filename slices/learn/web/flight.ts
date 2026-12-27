import { useLayoutEffect, useRef, useState } from "react";

const TURN_MS = 260;
const FLIGHT: KeyframeAnimationOptions = { duration: 540, easing: "cubic-bezier(0.65, 0, 0.2, 1)", fill: "both" };

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const middle = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

export const path = (card: DOMRect, gap: DOMRect): Keyframe[] => {
  const [from, to] = [middle(card), middle(gap)];
  const [x, y] = [to.x - from.x, to.y - from.y];
  return [
    { transform: "none", opacity: 1 },
    { offset: 0.36, transform: `translate(${x * 0.1}px, ${y * 0.05 - 42}px) scale(1.1)`, opacity: 1 },
    { transform: `translate(${x}px, ${y}px) scale(${gap.height / card.height})`, opacity: 0.1 },
  ];
};

export const useFlight = (flying: boolean, typed: boolean) => {
  const screen = useRef<HTMLDivElement>(null);
  const [landed, setLanded] = useState(false);
  useLayoutEffect(() => {
    if (!flying) return;
    const card = screen.current!.querySelector(".grab[data-raised]");
    const gap = screen.current!.querySelector(".gap");
    const from = card?.getBoundingClientRect();
    if (!card || !gap || !from?.height || still()) return setLanded(true);
    const flight = card.animate(path(from, gap.getBoundingClientRect()), { ...FLIGHT, delay: typed ? TURN_MS : 0 });
    flight.onfinish = () => setLanded(true);
    return () => flight.cancel();
  }, [flying]);
  return { screen, landed };
};
