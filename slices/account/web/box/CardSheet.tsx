import { useEffect, useRef, type CSSProperties } from "react";
import { Button, GrabCard } from "@ibbun/ui";
import { cardAt } from "./cards.ts";

export type Picked = { place: number; x: number; y: number };

type CardSheetProps = { picked: Picked; onNext: () => void; onClose: () => void };

export const CardSheet = ({ picked: { place, x, y }, onNext, onClose }: CardSheetProps) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current!.showModal(), []);
  const { pattern, meaning, use, example, english } = cardAt(place);
  return (
    <dialog
      ref={dialog}
      className="card-sheet"
      aria-labelledby="card-meaning"
      style={{ "--from-x": `${x}px`, "--from-y": `${y}px` } as CSSProperties}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && dialog.current!.close()}
    >
      <div className="card-sheet-body">
        <div key={place} className="card-sheet-card">
          <GrabCard pattern={pattern.join("")} />
        </div>
        <div className="card-sheet-text">
          <h2 id="card-meaning">{meaning}</h2>
          <p>{use}</p>
          <p className="card-sheet-example" lang="ja">
            {example}
          </p>
          <p>{english}</p>
          <div className="card-sheet-actions">
            <Button variant="primary" onClick={() => dialog.current!.close()}>
              Close
            </Button>
            <Button onClick={onNext}>Next card</Button>
          </div>
        </div>
      </div>
    </dialog>
  );
};
