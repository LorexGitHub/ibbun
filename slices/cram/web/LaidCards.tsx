import type { CSSProperties } from "react";
import { GrabCard } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";
import type { Question } from "../contract.ts";
import type { Answered } from "./answering.ts";
import { t } from "./words.ts";

type Table = { question: Question; answered: Answered | null; landed: boolean; down: boolean; onTake?: (id: StudyItemId) => void };

const marksOf = (asked: boolean, taken: boolean, { passed }: Answered) => ({
  "data-asked": asked || undefined,
  "data-raised": (asked && !passed) || undefined,
  "data-missed": (taken && !asked) || undefined,
});

const Laid = ({ card, place, question, answered, landed, down, onTake }: Table & { card: Question["cards"][number]; place: number }) => {
  const asked = card.studyItemId === question.studyItemId;
  const style = { "--place": place } as CSSProperties;
  if (asked && landed) return <span className="cram-place" style={style} />;
  return (
    <button
      type="button"
      className="cram-place"
      aria-label={down ? t("Face-down card") : card.pattern}
      disabled={!onTake}
      {...(answered && marksOf(asked, answered.taken === card.studyItemId, answered))}
      style={style}
      onClick={onTake && (() => onTake(card.studyItemId))}
    >
      <span className="cram-card" data-down={down || undefined}>
        <span className="cram-front">
          <GrabCard pattern={card.pattern} />
        </span>
        <span className="grab-back" />
      </span>
    </button>
  );
};

export const LaidCards = (table: Table) => (
  <div className="cram-mat">
    <div className="cram-cards" role="group" aria-label={t("Cards on the mat")}>
      {table.question.cards.map((card, place) => (
        <Laid key={card.studyItemId} card={card} place={place} {...table} />
      ))}
    </div>
  </div>
);
