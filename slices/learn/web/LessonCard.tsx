import { useState, type ReactNode } from "react";
import { Button, Filled, GrabCard, ReadingCard, TableScreen } from "@ibbun/ui";
import type { Lesson } from "../contract.ts";

const factsOf = ({ formation, casualForms, notes }: Lesson) =>
  [
    { term: "Formation", text: formation.join(" / ") },
    { term: "Casual form", text: casualForms.join(" / ") },
    { term: "Notes", text: notes },
  ].filter(({ text }) => text);

const Back = ({ lesson }: { lesson: Lesson }) => (
  <div className="lesson-back">
    <h2 aria-label={lesson.pattern}>
      <GrabCard pattern={lesson.pattern} />
    </h2>
    <p className="lesson-meaning" lang="en">
      {lesson.meaning}
    </p>
    <dl>
      {factsOf(lesson).map(({ term, text }) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
    {lesson.japaneseExplanation && (
      <p lang="ja" className="lesson-explanation">
        {lesson.japaneseExplanation}
      </p>
    )}
  </div>
);

const Front = ({ pattern, onTurn }: { pattern: string; onTurn: () => void }) => (
  <h2 className="lesson-front">
    <button type="button" aria-label={pattern} onClick={onTurn}>
      <GrabCard pattern={pattern} />
    </button>
  </h2>
);

const Sentences = ({ examples, turned }: { examples: Lesson["examples"]; turned: boolean }) => (
  <div className="lesson-sentences">
    {examples.map(({ before, target, after, translationEn }) => (
      <ReadingCard key={before + target + after} translation={turned && translationEn && <p lang="en">{translationEn}</p>}>
        {before}
        <Filled>{target}</Filled>
        {after}
      </ReadingCard>
    ))}
  </div>
);

const askOf = (count: number, turned: boolean) => {
  if (turned) return `Read ${count === 1 ? "it" : "them"} again with the meaning in mind.`;
  return `Read the ${count === 1 ? "sentence" : `${count} sentences`}. What does the card do?`;
};

type Props = { lesson: Lesson; last: boolean; count: ReactNode; onNext: () => void; onKnown: () => void };

export const LessonCard = ({ lesson, last, count, onNext, onKnown }: Props) => {
  const [turned, setTurned] = useState(false);
  const turn = () => setTurned(true);
  return (
    <TableScreen
      panel={
        <div className="learn-actions">
          {turned && <Button onClick={onKnown}>Mark as Known</Button>}
          <Button variant="primary" hotkey="Enter" onClick={turned ? onNext : turn}>
            {turned ? (last ? "Start quiz" : "Next") : "Turn it over"}
          </Button>
        </div>
      }
    >
      <section className="lesson" data-turned={turned || undefined}>
        <div className="lesson-ask">
          {count}
          <p>{askOf(lesson.examples.length, turned)}</p>
        </div>
        {turned ? <Back lesson={lesson} /> : <Front pattern={lesson.pattern} onTurn={turn} />}
        <Sentences examples={lesson.examples} turned={turned} />
      </section>
    </TableScreen>
  );
};
