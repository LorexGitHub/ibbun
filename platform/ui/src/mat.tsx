import { useState, type CSSProperties, type ReactNode } from "react";
import { GrabCard } from "./karuta.tsx";
import { t } from "./words.ts";

export type MatCard = { id: string; pattern: string };
type Cards = readonly (MatCard | null)[];
type Swept = { card: MatCard; place: number };

type MatProps = {
  cards: Cards;
  onTake?: (id: string) => void;
  raised?: string;
  missed?: string;
  faceDown?: boolean;
};

const COLUMNS = 4;

const at = (place: number): CSSProperties => ({ gridArea: `${Math.floor(place / COLUMNS) + 1} / ${(place % COLUMNS) + 1}` });

const takenFrom = (before: Cards, now: Cards): Swept[] =>
  before.flatMap((card, place) => (card && !now.some((other) => other?.id === card.id) ? [{ card, place }] : []));

const useSwept = (cards: Cards) => {
  const [before, setBefore] = useState(cards);
  const [swept, setSwept] = useState<Swept[]>([]);
  if (before !== cards) {
    setBefore(cards);
    setSwept([...swept, ...takenFrom(before, cards)]);
  }
  return { swept, clear: (gone: Swept) => setSwept((all) => all.filter((one) => one !== gone)) };
};

const useEntrance = (faceDown: boolean) => {
  const [first] = useState(faceDown);
  const [turned, setTurned] = useState(false);
  if (!turned && faceDown !== first) setTurned(true);
  return turned ? "turn" : "deal";
};

const Place = ({ card, place, onTake, raised, missed, faceDown }: { card: MatCard | null; place: number; onTake?: (id: string) => void; raised: boolean; missed: boolean; faceDown: boolean }) => {
  if (!card) return <span className="grab-empty" aria-hidden style={at(place)} />;
  if (faceDown && !raised) return <span className="grab-back" aria-hidden style={at(place)} />;
  return (
    <button type="button" className="grab" aria-label={card.pattern} disabled={!onTake} data-raised={raised || undefined} data-missed={missed || undefined} style={at(place)} onClick={() => onTake?.(card.id)}>
      <GrabCard pattern={card.pattern} />
    </button>
  );
};

export const Mat = ({ cards, onTake, raised, missed, faceDown = false }: MatProps) => {
  const { swept, clear } = useSwept(cards);
  const entrance = useEntrance(faceDown);
  return (
    <div className="mat">
      <div className="mat-cards" role="group" aria-label={t("Cards on the mat")} data-entrance={entrance}>
        {cards.map((card, place) => (
          <Place key={card ? `card ${card.id}` : `empty ${place}`} card={card} place={place} onTake={onTake} raised={card?.id === raised} missed={card !== null && card.id === missed} faceDown={faceDown} />
        ))}
        {swept.map((gone) => (
          <span key={`swept ${gone.card.id}`} className="grab-swept" aria-hidden style={at(gone.place)} onAnimationEnd={() => clear(gone)}>
            <GrabCard pattern={gone.card.pattern} />
          </span>
        ))}
      </div>
    </div>
  );
};

export const TableScreen = ({ panel, children }: { panel?: ReactNode; children: ReactNode }) => (
  <div className="mat-screen table-screen">
    <div className="table-body">{children}</div>
    {panel && <div className="mat-panel">{panel}</div>}
  </div>
);

type MatScreenProps = {
  heading?: ReactNode;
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
