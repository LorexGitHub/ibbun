import { useRef } from "react";
import { GrabCard } from "@ibbun/ui";
import { useLanding } from "./flight.ts";

export const PatternCard = ({ id, pattern, down = false }: { id: string; pattern: string; down?: boolean }) => {
  const card = useRef<HTMLSpanElement>(null);
  useLanding(card, id, down);
  return (
    <span ref={card} className="pattern-card" data-down={down || undefined} aria-hidden="true">
      <span className="pattern-front">
        <GrabCard pattern={pattern} />
      </span>
      <span className="grab-back" />
    </span>
  );
};
