import { useState, type ReactNode } from "react";
import { Button, Screen, type Water } from "@ibbun/ui";
import type { Lesson } from "../contract.ts";
import { glyphSize } from "./batch-view.ts";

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
  </>
);

/** The Example is printed under water: it is what the Learner reads last, beside the action. */
const Example = ({ lesson }: { lesson: Lesson }) => (
  <div className="lesson-example">
    <p className="jp" lang="ja">
      {lesson.example.japanese}
    </p>
    {lesson.example.translationEn && <p lang="en">{lesson.example.translationEn}</p>}
  </div>
);

/** The Grammar Point's pattern, the display type that floats on the surface; a long pattern is smaller. */
const Glyph = ({ title }: { title: string }) => (
  <h2 className={`learn-glyph learn-glyph--${glyphSize(title)}`} lang="ja">
    {title}
  </h2>
);

type Props = { lesson: Lesson; last: boolean; water: Water; count: ReactNode; onNext: () => void; onKnown: () => void };

/**
 * One Grammar Point as a card with two sides. The front asks whether the Learner knows it. The back teaches it: meaning, formation, casual form and an Example. The answer changes nothing: only "Mark as Known" keeps the item out of the quiz.
 */
export const LessonCard = ({ lesson, last, water, count, onNext, onKnown }: Props) => {
  const [said, setSaid] = useState(false);
  return (
    <Screen
      water={water}
      surface={<Glyph title={lesson.title} />}
      sky={
        <section className="lesson-card">
          {count}
          {said && <Facts lesson={lesson} />}
        </section>
      }
      seabed={
        said ? (
          <>
            <Example lesson={lesson} />
            <div className="lesson-actions">
              <Button variant="primary" hotkey="Enter" onClick={onNext}>
                {last ? "Start quiz" : "Next"}
              </Button>
              <Button onClick={onKnown}>Mark as Known</Button>
            </div>
          </>
        ) : (
          <div className="lesson-actions">
            <Button variant="primary" hotkey="2" onClick={() => setSaid(true)}>
              I know this
            </Button>
            <Button hotkey="1" onClick={() => setSaid(true)}>
              Not yet
            </Button>
          </div>
        )
      }
    />
  );
};
