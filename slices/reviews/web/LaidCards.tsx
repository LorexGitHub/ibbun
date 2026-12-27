import type { CSSProperties } from "react";
import { GrabCard } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";
import type { ReviewPrompt } from "../contract.ts";
import type { Answered } from "./answering.ts";

type Laid = { prompt: ReviewPrompt; answered: Answered | null; landed: boolean; down: boolean; onTake?: (id: StudyItemId) => void };

const markOf = (asked: boolean, taken: boolean, { response }: Answered) => {
  if (response.passed) return {};
  return { "data-raised": asked || undefined, "data-missed": (taken && !asked) || undefined };
};

const Laid = ({ card, place, prompt, answered, landed, down, onTake }: Laid & { card: ReviewPrompt["cards"][number]; place: number }) => {
  const asked = card.studyItemId === prompt.studyItemId;
  const style = { "--place": place } as CSSProperties;
  if (asked && landed) return <span className="laid-place" style={style} />;
  return (
    <button
      type="button"
      className="laid-place"
      aria-label={down ? "Face-down card" : card.pattern}
      disabled={!onTake}
      data-asked={(asked && answered !== null) || undefined}
      {...(answered && markOf(asked, answered.taken === card.studyItemId, answered))}
      style={style}
      onClick={() => onTake?.(card.studyItemId)}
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
    <div className="laid-cards" role="group" aria-label="Cards on the mat">
      {props.prompt.cards.map((card, place) => (
        <Laid key={card.studyItemId} card={card} place={place} {...props} />
      ))}
    </div>
  </div>
);
