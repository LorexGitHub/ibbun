import type { CSSProperties } from "react";
import { GrabCard } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";
import type { ReviewPrompt } from "../contract.ts";
import type { Answered } from "./answering.ts";
import { t } from "./words.ts";

type Laid = { prompt: ReviewPrompt; answered: Answered | null; landed: boolean; down: boolean; onTake?: (id: StudyItemId) => void };

const marksOf = (asked: boolean, taken: boolean, { response: { passed } }: Answered) => ({
  "data-asked": asked || undefined,
  "data-raised": (asked && !passed) || undefined,
  "data-missed": (taken && !asked) || undefined,
});

const Laid = ({ card, place, prompt, answered, landed, down, onTake }: Laid & { card: ReviewPrompt["cards"][number]; place: number }) => {
  const asked = card.studyItemId === prompt.studyItemId;
  const style = { "--place": place } as CSSProperties;
  if (asked && landed) return <span className="laid-place" style={style} />;
  return (
    <button
      type="button"
      className="laid-place"
      aria-label={down ? t("Face-down card") : card.pattern}
      disabled={!onTake}
      {...(answered && marksOf(asked, answered.taken === card.studyItemId, answered))}
      style={style}
      onClick={onTake && (() => onTake(card.studyItemId))}
    >
      <span className="laid-card" data-down={down || undefined}>
        <span className="laid-front">
          <GrabCard pattern={card.pattern} />
        </span>
        <span className="grab-back" />
      </span>
    </button>
  );
};

export const LaidCards = (props: Laid) => (
  <div className="laid">
    <div className="laid-cards" role="group" aria-label={t("Cards on the mat")}>
      {props.prompt.cards.map((card, place) => (
        <Laid key={card.studyItemId} card={card} place={place} {...props} />
      ))}
    </div>
  </div>
);
