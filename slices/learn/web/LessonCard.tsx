import { Fragment, useState, type ReactNode } from "react";
import { withReadings } from "@ibbun/content-graph/card-readings";
import { Button, Filled, Furigana, GrabCard, language, ReadingCard, SessionTitle, TableScreen } from "@ibbun/ui";
import type { Lesson } from "../contract.ts";
import { Progress } from "./Progress.tsx";
import { t } from "./words.ts";

const factsOf = ({ formation, casualForms, notes }: Lesson) =>
  [
    { term: t("Formation"), text: formation.join(" / ") },
    { term: t("Casual form"), text: casualForms.join(" / ") },
    { term: t("Notes"), text: notes },
  ].flatMap(({ term, text }) => (text ? [{ term, text }] : []));

const Annotated = ({ text }: { text: string }) =>
  withReadings(text).map((segment, i) => (segment.reading ? <Furigana key={i} segments={[segment]} /> : <Fragment key={i}>{segment.text}</Fragment>));

const Back = ({ lesson }: { lesson: Lesson }) => (
  <div className="lesson-back">
    <p className="lesson-meaning" lang="en">
      {lesson.meaning}
    </p>
    <dl>
      {factsOf(lesson).map(({ term, text }) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>
            <Annotated text={text} />
          </dd>
        </div>
      ))}
    </dl>
    {lesson.japaneseExplanation && <p lang="ja"><Annotated text={lesson.japaneseExplanation} /></p>}
  </div>
);

const Turning = ({ lesson, turned, onTurn }: { lesson: Lesson; turned: boolean; onTurn: () => void }) => {
  const [seen, setSeen] = useState(turned);
  if (turned && !seen) setSeen(true);
  return (
    <div className="lesson-turn" onClick={onTurn}>
      <div className="lesson-faces">
        <h2 className="lesson-front">
          <button type="button" aria-label={lesson.pattern} aria-pressed={turned}>
            <GrabCard pattern={lesson.pattern} />
          </button>
        </h2>
        <div className="lesson-behind" aria-hidden={!turned}>
          {seen && <Back lesson={lesson} />}
        </div>
      </div>
    </div>
  );
};

const Sentences = ({ examples, turned }: { examples: Lesson["examples"]; turned: boolean }) => (
  <div className="lesson-sentences">
    {examples.map(({ before, target, after, translationEn }) => (
      <ReadingCard key={`${before}${target}${after}`} translation={turned && translationEn && <p lang="en">{translationEn}</p>}>
        {before}
        <Filled>{target}</Filled>
        {after}
      </ReadingCard>
    ))}
  </div>
);

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

const takeThe = (cards: number) => (cards === 1 ? t("Take the card") : t("Take the {n} cards", { n: language() === "ja" ? cards : (NUMBERS[cards] ?? cards) }));

const mainOf = (turned: boolean, toTake: number | null) => {
  if (!turned) return t("Turn it over");
  return toTake === null ? t("Next card") : takeThe(toTake);
};

type Props = { lesson: Lesson; at: number; of: number; toTake: number | null; alert: ReactNode; onNext: () => void; onKnown: () => void };

export const LessonCard = ({ lesson, at, of, toTake, alert, onNext, onKnown }: Props) => {
  const [turned, setTurned] = useState(false);
  const turn = () => setTurned(!turned);
  return (
    <TableScreen
      panel={
        <div className="learn-actions">
          {alert}
          {turned && <Button onClick={onKnown}>{t("Mark as Known")}</Button>}
          <Button variant="primary" hotkey="Enter" onClick={turned ? onNext : turn}>
            {mainOf(turned, toTake)}
          </Button>
        </div>
      }
    >
      <SessionTitle>
        <h1>
          {t("New card {at} of {of}", { at, of })}
        </h1>
      </SessionTitle>
      <Progress done={at - 1} of={of} />
      <section className="lesson" data-turned={turned}>
        <Turning lesson={lesson} turned={turned} onTurn={turn} />
        <Sentences examples={lesson.examples} turned={turned} />
      </section>
    </TableScreen>
  );
};
