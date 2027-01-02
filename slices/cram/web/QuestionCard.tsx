import type { FormEvent } from "react";
import { Button, Filled, Gap, KanaInput, ReadingCard } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";
import type { GrabCard, Question } from "../contract.ts";
import { useAnswering, type Answered, type Answering } from "./answering.ts";
import type { CramClient } from "./client.ts";
import { useFlight, useLeaving } from "./flight.ts";
import { LaidCards } from "./LaidCards.tsx";
import { message, rich, t } from "./words.ts";

const linesOf = ({ translationEn, hint }: Question, hintOpen: boolean) => [translationEn, hintOpen && hint].filter((line) => typeof line === "string" && line !== "");

const Asked = ({ question, hintOpen, filled }: { question: Question; hintOpen: boolean; filled: Answered | null }) => {
  const { before, target, after } = question.sentence;
  const lines = linesOf(question, hintOpen);
  return (
    <ReadingCard translation={lines.length > 0 && lines.map((line, n) => <p key={n}>{line}</p>)}>
      {before}
      {filled ? <Filled verdict={filled.passed ? "right" : "miss"}>{target}</Filled> : <Gap />}
      {after}
    </ReadingCard>
  );
};

const Typed = ({ question, a }: { question: Question; a: Answering }) => {
  const check = (event: FormEvent) => {
    event.preventDefault();
    a.check();
  };
  return (
    <form className="cram-typed" onSubmit={check}>
      {question.facets.map(({ facet, label }, n) => (
        <KanaInput key={facet} ime="hiragana" aria-label={message(label)} placeholder={t("Type the missing part")} autoFocus={n === 0} autoCapitalize="off" spellCheck={false} value={a.typed[n]!.input} onChange={(e) => a.type(facet, e.target.value)} />
      ))}
      <Button variant="primary" type="submit" hotkey="Enter" disabled={a.busy}>
        {t("Check")}
      </Button>
    </form>
  );
};

type Turning = { down: boolean; onTurn: () => void };

const Before = ({ question, a, down, onTurn }: { question: Question; a: Answering } & Turning) => (
  <>
    {down && <Typed question={question} a={a} />}
    {a.note && <p role="alert">{message(a.note)}</p>}
    <div className="cram-more">
      {question.hint && !a.hintOpen && <Button onClick={a.openHint}>{t("Hint")}</Button>}
      <Button onClick={onTurn}>{down ? t("Cards up") : t("Cards down")}</Button>
      <Button disabled={a.busy} onClick={a.reveal}>
        {t("Show answer")}
      </Button>
    </div>
  </>
);

const Meaning = ({ card }: { card: GrabCard }) => (
  <p>
    <b lang="ja">{card.pattern}</b> {card.meaning}
  </p>
);

const cardIn = ({ cards }: Question, id: StudyItemId | undefined) => cards.find((c) => c.studyItemId === id);

const MissedWith = ({ question, answered: { taken, revealed }, typed }: { question: Question; answered: Answered; typed: string }) => {
  const card = cardIn(question, taken);
  if (card) return <Meaning card={card} />;
  return !revealed && <p>{rich("You typed {typed}", { typed: <b lang="ja">{typed}</b> })}</p>;
};

const VerdictOn = ({ question, answered, typed }: { question: Question; answered: Answered; typed: string }) => {
  const target = cardIn(question, question.studyItemId)!;
  return (
    <div role="status" className="cram-verdict">
      <strong>{answered.passed ? t("Right.") : rich("It was {pattern}.", { pattern: <span lang="ja">{target.pattern}</span> })}</strong>
      {answered.results.map((r) => r.message && <p key={r.facet}>{r.message}</p>)}
      {!answered.passed && <MissedWith question={question} answered={answered} typed={typed} />}
      <Meaning card={target} />
    </div>
  );
};

const marked = (is: boolean) => is || undefined;

type Props = { question: Question; client: CramClient; left: number; progress: number; onNext: (passed: boolean) => void } & Turning;

export const QuestionCard = ({ question, client, left, progress, down, onTurn, onNext }: Props) => {
  const a = useAnswering(question, client);
  const { answered } = a;
  const typing = down && !answered;
  const { screen, landed, filled } = useFlight(answered, down);
  const { leaving, leave } = useLeaving(() => answered && onNext(answered.passed));
  return (
    <div ref={screen} className="mat-screen cram-play" data-field={marked(typing)} data-leaving={marked(leaving)}>
      <header className="cram-head">
        <p className="cram-count">
          {rich("{left} to take", { left: <b>{left}</b> })}
        </p>
        <div className="cram-progress" aria-hidden="true">
          <i style={{ scale: `${progress} 1` }} />
        </div>
      </header>
      <div className="cram-sentence">
        <Asked question={question} hintOpen={a.hintOpen} filled={filled ? answered : null} />
      </div>
      <LaidCards question={question} answered={answered} landed={landed} down={typing} onTake={down || answered ? undefined : a.take} />
      <div className="cram-panel" key={answered ? "after" : "before"}>
        {answered ? (
          <div className="cram-after">
            <VerdictOn question={question} answered={answered} typed={a.typed.map(({ input }) => input).join(" ")} />
            <Button variant="primary" hotkey="Enter" disabled={leaving} onClick={leave}>
              {t("Next")}
            </Button>
          </div>
        ) : (
          <Before question={question} a={a} down={down} onTurn={onTurn} />
        )}
      </div>
    </div>
  );
};
