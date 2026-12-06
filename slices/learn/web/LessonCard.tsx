import { useState } from "react";
import { Button, Card } from "@ibbun/ui";
import type { Lesson } from "../contract.ts";

const Facts = ({ lesson }: { lesson: Lesson }) => (
  <>
    <p className="lesson-meaning" lang="en">
      {lesson.meaning}
    </p>
    <dl className="lesson-details">
      {lesson.formation.length > 0 && (
        <div>
          <dt>Formation</dt>
          <dd>{lesson.formation.join(" / ")}</dd>
        </div>
      )}
      {lesson.casualForms.length > 0 && (
        <div>
          <dt>Casual form</dt>
          <dd>{lesson.casualForms.join(" / ")}</dd>
        </div>
      )}
      {lesson.notes && (
        <div>
          <dt>Notes</dt>
          <dd>{lesson.notes}</dd>
        </div>
      )}
    </dl>
    {lesson.japaneseExplanation && (
      <p lang="ja" className="jp lesson-explanation">
        {lesson.japaneseExplanation}
      </p>
    )}
    <div className="lesson-example">
      <p className="jp" lang="ja">
        {lesson.example.japanese}
      </p>
      {lesson.example.translationEn && <p lang="en">{lesson.example.translationEn}</p>}
    </div>
  </>
);

type Props = { lesson: Lesson; last: boolean; onNext: () => void; onKnown: () => void };

/**
 * One Grammar Point as a card with two sides. The front asks whether the Learner knows it. The back teaches it: meaning, formation, casual form and an Example. The answer changes nothing: only "Mark as Known" keeps the item out of the quiz.
 */
export const LessonCard = ({ lesson, last, onNext, onKnown }: Props) => {
  const [said, setSaid] = useState(false);
  return (
    <Card className="lesson-card">
      <h2 className="jp" lang="ja">
        {lesson.title}
      </h2>
      {said ? (
        <>
          <Facts lesson={lesson} />
          <div className="lesson-actions">
            <Button onClick={onKnown}>Mark as Known</Button>
            <Button variant="primary" hotkey="Enter" onClick={onNext}>
              {last ? "Start quiz" : "Next"}
            </Button>
          </div>
        </>
      ) : (
        <div className="lesson-actions">
          <Button hotkey="1" onClick={() => setSaid(true)}>
            Not yet
          </Button>
          <Button variant="primary" hotkey="2" onClick={() => setSaid(true)}>
            I know this
          </Button>
        </div>
      )}
    </Card>
  );
};
