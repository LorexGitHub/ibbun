import { Fragment, type ReactNode } from "react";
import { Button, Filled, Gap, Input, KanaInput, Mat, MatScreen, ReadingCard } from "@ibbun/ui";
import type { Batch, GrabCard, QuizPrompt } from "../contract.ts";
import { acceptedOf, shownByDefault } from "./check.ts";
import { useFlight } from "./flight.ts";
import type { Reply } from "./queue.ts";
import { useQuestion, type Answered, type Question } from "./use-question.ts";
import { message, rich, t } from "./words.ts";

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
      const common = { "aria-label": t("Answer"), value: q.inputs[facet], autoFocus: true, autoCapitalize: "off", spellCheck: false, onChange: (e: { target: { value: string } }) => q.type(facet, e.target.value) };
      return convertRomaji ? <KanaInput key={facet} ime="hiragana" {...common} /> : <Input key={facet} {...common} lang="ja" autoComplete="off" />;
    })}
    <Button variant="primary" type="submit" hotkey="Enter">
      {t("Check")}
    </Button>
    {Object.entries(q.notes).map(([facet, note]) => (
      <p key={facet} role="alert">
        {message(note)}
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
  return marked.map(({ facet, message: why }) => (
    <p key={facet.facet}>
      {why && `${why} `}
      {rich("The answer is {answer}", { answer: <b lang="ja">{acceptedOf(facet).join(" / ")}</b> })}
    </p>
  ));
};

const Verdict = ({ prompt, answered }: { prompt: QuizPrompt; answered: Answered }) => (
  <div role="status" className="quiz-verdict">
    {prompt.cards.map(
      (card) =>
        card.studyItemId === prompt.studyItemId && (
          <Fragment key={card.studyItemId}>
            <strong>{answered.passed ? t("Right.") : rich("It was {pattern}.", { pattern: <span lang="ja">{card.pattern}</span> })}</strong>
            {!answered.passed && <Missed answered={answered} />}
            <Meaning card={card} />
          </Fragment>
        ),
    )}
  </div>
);

const matOf = (prompt: QuizPrompt, landed: boolean) =>
  prompt.cards.map(({ studyItemId, pattern }) => (landed && studyItemId === prompt.studyItemId ? null : { id: studyItemId, pattern }));

type Props = { prompt: QuizPrompt; preferences: Preferences; down: boolean; onTurn: () => void; progress: ReactNode; failed: string | null; sending: boolean; onDone: (reply: Reply) => void };

const Asking = ({ prompt, preferences, down, onTurn, q }: Pick<Props, "prompt" | "preferences" | "down" | "onTurn"> & { q: Question }) => (
  <>
    {down && <Typed prompt={prompt} q={q} convertRomaji={preferences.convertRomaji} />}
    <Button onClick={onTurn}>{down ? t("Cards up") : t("Cards down")}</Button>
  </>
);

const After = ({ prompt, answered, sending, onNext }: { prompt: QuizPrompt; answered: Answered; sending: boolean; onNext: () => void }) => (
  <>
    <Verdict prompt={prompt} answered={answered} />
    <Button variant="primary" hotkey="Enter" disabled={sending} onClick={onNext}>
      {t("Next")}
    </Button>
  </>
);

const verdictOf = (answered: Answered | null) => {
  if (!answered) return undefined;
  return answered.passed ? "right" : "miss";
};

const missedIn = (answered: Answered) => (answered.passed ? undefined : answered.taken?.studyItemId);

type OnMatProps = { prompt: QuizPrompt; answered: Answered | null; landed: boolean; down: boolean; onTake: (card: GrabCard) => void };

const OnMat = ({ prompt, answered, landed, down, onTake }: OnMatProps) => {
  const cards = matOf(prompt, landed);
  if (answered) return <Mat cards={cards} raised={prompt.studyItemId} missed={missedIn(answered)} faceDown={down} />;
  const take = (id: string) => prompt.cards.filter((c) => c.studyItemId === id).forEach(onTake);
  return <Mat cards={cards} onTake={down ? undefined : take} faceDown={down} />;
};

export const QuestionCard = ({ prompt, preferences, down, onTurn, progress, failed, sending, onDone }: Props) => {
  const q = useQuestion(prompt, preferences.convertRomaji, onDone);
  const { answered } = q;
  const verdict = verdictOf(answered);
  const { screen, landed } = useFlight(verdict === "right", down);
  return (
    <div ref={screen} className="quiz" data-verdict={verdict}>
      <MatScreen
        typing={down && !answered}
        heading={progress}
        sentence={<Sentence prompt={prompt} answered={answered} filled={landed || verdict === "miss"} preferences={preferences} />}
        mat={<OnMat prompt={prompt} answered={answered} landed={landed} down={down} onTake={q.take} />}
        panel={
          <div className="quiz-panel">
            {failed && <p role="alert">{message(failed)}</p>}
            {answered ? <After prompt={prompt} answered={answered} sending={sending} onNext={() => q.next(answered)} /> : <Asking prompt={prompt} preferences={preferences} down={down} onTurn={onTurn} q={q} />}
          </div>
        }
      />
    </div>
  );
};
