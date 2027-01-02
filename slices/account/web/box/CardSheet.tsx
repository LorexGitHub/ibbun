import { useEffect, useRef } from "react";
import { Button } from "@ibbun/ui";
import { cardAt } from "./cards.ts";
import { t } from "../words.ts";

type CardSheetProps = { place: number; onNext: () => void; onClose: () => void };

export const CardSheet = ({ place, onNext, onClose }: CardSheetProps) => {
  const actions = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    actions.current!.querySelector("button")!.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement) requestAnimationFrame(() => before.focus({ preventScroll: true }));
    };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  const { pattern, meaning, use, example, english } = cardAt(place);
  return (
    <div className="account-paper card-sheet" role="dialog" aria-labelledby="card-meaning">
      <div key={`meaning ${place}`} className="card-sheet-part">
        <h2 id="card-meaning">
          <span lang="ja">{pattern.join("")}</span> {meaning}
        </h2>
        <p>{use}</p>
      </div>
      <div key={`example ${place}`} className="card-sheet-part">
        <p className="card-sheet-example" lang="ja">
          {example}
        </p>
        <p>{english}</p>
      </div>
      <div ref={actions} className="card-sheet-actions">
        <Button variant="primary" onClick={onClose}>
          {t("Close")}
        </Button>
        <Button onClick={onNext}>{t("Next card")}</Button>
      </div>
    </div>
  );
};
