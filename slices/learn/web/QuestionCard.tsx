import { Fragment, type ReactNode } from "react";
import { Button, Filled, Gap, Input, KanaInput, Mat, MatScreen, ReadingCard } from "@ibbun/ui";
import type { Batch, GrabCard, QuizPrompt } from "../contract.ts";
import { acceptedOf, shownByDefault } from "./check.ts";
import { useFlight } from "./flight.ts";
import type { Reply } from "./queue.ts";
import { useQuestion, type Answered, type Question } from "./use-question.ts";

type Preferences = Batch["preferences"];

const linesOf = (prompt: QuizPrompt, answered: Answered | null, preferences: Preferences) => {
  const shown = shownByDefault(preferences.explanations, prompt.japaneseExplanation);
  return [
    { lang: "en", text: (shown.translation || answered) && prompt.translationEn },
    { lang: "ja", text: shown.explanation && prompt.japaneseExplanation },
  ].filter(({ text }) => text);
};

const Sentence = ({ prompt, answered, filled, preferences }: { prompt: QuizPrompt; answered: Answered | null; filled: boolean; preferences: Preferences }) => {
  const { before, target, after } = prompt.sentence;
  const lines = linesOf(prompt, answered, preferences);
  return (
    <ReadingCard translation={lines.length > 0 && lines.map(({ lang, text }) => <p key={lang} lang={lang}>{text}</p>)}>
      {before}
      {answered && filled ? <Filled verdict={answered.passed ? "right" : "miss"}>{target}</Filled> : <Gap />}
      {after}
    </ReadingCard>
  );
};

const Typed = ({ prompt, q, convertRomaji }: { prompt: QuizPrompt; q: Question; convertRomaji: boolean }) => (
  <form className="quiz-typed" onSubmit={q.check}>
    {prompt.facets.map(({ facet }) => {
      const common = { "aria-label": "Answer", value: q.inputs[facet], autoFocus: true, autoCapitalize: "off", spellCheck: false, onChange: (e: { target: { value: string } }) => q.type(facet, e.target.value) };
      return convertRomaji ? <KanaInput key={facet} ime="hiragana" {...common} /> : <Input key={facet} {...common} lang="ja" autoComplete="off" />;
    })}
    <Button variant="primary" type="submit" hotkey="Enter">
      Check
    </Button>
    {Object.entries(q.notes).map(([facet, note]) => (
      <p key={facet} role="alert">
        {note}
      </p>
    ))}
  </form>
);

const Meaning = ({ card }: { card: GrabCard }) => (
  <p>
    <b lang="ja">{card.pattern}</b> {card.meaning}
  </p>
);

const Missed = ({ answered: { taken, marked } }: { answered: Answered }) => {
  if (taken) return <Meaning card={taken} />;
  return marked.map(({ facet, message }) => (
    <p key={facet.facet}>
      {message && `${message} `}
      The answer is <b lang="ja">{acceptedOf(facet).join(" / ")}</b>
    </p>
  ));
};

const Verdict = ({ prompt, answered }: { prompt: QuizPrompt; answered: Answered }) => (
  <div role="status" className="quiz-verdict">
    {prompt.cards.map(
      (card) =>
        card.studyItemId === prompt.studyItemId && (
          <Fragment key={card.studyItemId}>
            <strong>{answered.passed ? "Right." : <>It was <span lang="ja">{card.pattern}</span>.</>}</strong>
            {!answered.passed && <Missed answered={answered} />}
            <Meaning card={card} />
          </Fragment>
        ),
    )}
  </div>
);

const matOf = (prompt: QuizPrompt, landed: boolean) =>
  prompt.cards.map(({ studyItemId, pattern }) => (landed && studyItemId === prompt.studyItemId ? null : { id: studyItemId, pattern }));

type Props = { prompt: QuizPrompt; preferences: Preferences; down: boolean; onTurn: () => void; progress: ReactNode; failed: string | null; onDone: (reply: Reply) => void };

const Asking = ({ prompt, preferences, down, onTurn, q }: Pick<Props, "prompt" | "preferences" | "down" | "onTurn"> & { q: Question }) => (
  <>
    {down ? <Typed prompt={prompt} q={q} convertRomaji={preferences.convertRomaji} /> : <p>Take the card that fits.</p>}
    <Button onClick={onTurn}>{down ? "Cards up" : "Cards down"}</Button>
  </>
);

const After = ({ prompt, answered, onNext }: { prompt: QuizPrompt; answered: Answered; onNext: () => void }) => (
  <>
    <Verdict prompt={prompt} answered={answered} />
    <Button variant="primary" hotkey="Enter" onClick={onNext}>
      Next
    </Button>
  </>
);

export const QuestionCard = ({ prompt, preferences, down, onTurn, progress, failed, onDone }: Props) => {
  const q = useQuestion(prompt, preferences.convertRomaji, onDone);
  const { answered } = q;
  const { screen, landed } = useFlight(answered?.passed === true, down);
  const take = (id: string) => prompt.cards.filter((c) => c.studyItemId === id).forEach(q.take);
  return (
    <div ref={screen} className="quiz" data-verdict={answered ? (answered.passed ? "right" : "miss") : undefined}>
      <MatScreen
        typing={down && !answered}
        heading={progress}
        sentence={<Sentence prompt={prompt} answered={answered} filled={landed || answered?.passed === false} preferences={preferences} />}
        mat={<Mat cards={matOf(prompt, landed)} onTake={down || answered ? undefined : take} raised={answered ? prompt.studyItemId : undefined} missed={answered && !answered.passed ? answered.taken?.studyItemId : undefined} faceDown={down} />}
        panel={
          <div className="quiz-panel">
            {failed && <p role="alert">{failed}</p>}
            {answered ? <After prompt={prompt} answered={answered} onNext={() => q.next(answered)} /> : <Asking prompt={prompt} preferences={preferences} down={down} onTurn={onTurn} q={q} />}
          </div>
        }
      />
    </div>
  );
};
