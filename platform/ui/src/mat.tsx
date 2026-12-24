import type { ReactNode } from "react";
import { GrabCard } from "./karuta.tsx";
import { patternOf } from "./pattern.ts";

export type MatCard = { id: string; title: string };

type MatProps = {
  cards: readonly (MatCard | null)[];
  onTake?: (id: string) => void;
  raised?: string;
  faceDown?: boolean;
};

const Place = ({ card, onTake, raised, faceDown }: { card: MatCard | null; onTake?: (id: string) => void; raised: boolean; faceDown: boolean }) => {
  if (!card) return <span className="grab-empty" aria-hidden />;
  if (faceDown && !raised) return <span className="grab-back" aria-hidden />;
  return (
    <button type="button" className="grab" aria-label={patternOf(card.title)} disabled={!onTake} data-raised={raised || undefined} onClick={() => onTake?.(card.id)}>
      <GrabCard title={card.title} />
    </button>
  );
};

export const Mat = ({ cards, onTake, raised, faceDown = false }: MatProps) => (
  <div className="mat" role="group" aria-label="Cards on the mat">
    {cards.map((card, i) => (
      <Place key={i} card={card} onTake={onTake} raised={card?.id === raised} faceDown={faceDown} />
    ))}
  </div>
);

type MatScreenProps = {
  heading: ReactNode;
  sentence: ReactNode;
  mat: ReactNode;
  panel: ReactNode;
  beside?: ReactNode;
  typing?: boolean;
};

export const MatScreen = ({ heading, sentence, mat, panel, beside, typing = false }: MatScreenProps) => {
  const table = <div key="table" className="mat-table">{mat}</div>;
  const actions = <div key="panel" className="mat-panel">{panel}</div>;
  const next = beside && <div key="beside" className="mat-beside">{beside}</div>;
  return (
    <div className="mat-screen" data-typing={typing || undefined}>
      <header className="mat-heading">{heading}</header>
      <div className="mat-sentence">{sentence}</div>
      {typing ? [actions, table, next] : [table, next, actions]}
    </div>
  );
};
