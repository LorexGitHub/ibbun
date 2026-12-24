import type { FormEvent, ReactNode } from "react";
import { Button, Filled, Gap, Input, KanaInput, Mat, MatScreen, ReadingCard, useHome } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";
import type { Facet, GrabCard, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { FlagButton, flagAnswer, flaggableFacet, type Flag } from "../flags/FlagButton.tsx";
import { useAnswering, type Answered, type Answering, type Preferences, type Submit } from "./answering.ts";
import { shownByDefault, typedFor, type PromptFacet } from "./check.ts";
import { useFaceDown } from "./face-down.tsx";
import { useBegin } from "./begin.ts";

export type { Submit } from "./answering.ts";

const LABEL: Record<Facet, string> = { cloze: "Answer" };

type Line = { text: string; lang: "en" | "ja" };

const linesOf = (prompt: ReviewPrompt, a: Answering, preferences: Preferences): Line[] => {
  const shown = shownByDefault(preferences.explanations, prompt.japaneseExplanation);
  const lines: [string | null, Line["lang"], boolean][] = [
    [prompt.translationEn, "en", shown.translation || a.answered !== null || a.opened.includes("translation")],
    [prompt.japaneseExplanation, "ja", shown.explanation || a.opened.includes("explanation")],
    [prompt.hint, "en", a.opened.includes("hint")],
  ];
  return lines.flatMap(([text, lang, show]) => (show && text ? [{ text, lang }] : []));
};

const Asked = ({ prompt, a, preferences }: { prompt: ReviewPrompt; a: Answering; preferences: Preferences }) => {
  const { before, target, after } = prompt.sentence;
  const lines = linesOf(prompt, a, preferences);
  return (
    <ReadingCard translation={lines.length > 0 && lines.map(({ text, lang }) => <p key={text} lang={lang}>{text}</p>)}>
      {before}
      {a.answered ? <Filled verdict={a.answered.response.passed ? "right" : "miss"}>{target}</Filled> : <Gap />}
      {after}
    </ReadingCard>
  );
};

const FacetInput = (props: { facet: PromptFacet; value: string; convertRomaji: boolean; disabled: boolean; onChange: (value: string) => void }) => {
  const { facet, value, convertRomaji, disabled, onChange } = props;
  const { resting } = useHome();
  const begin = useBegin();
  const common = { "aria-label": LABEL[facet.facet], value, disabled, autoFocus: !resting, onFocus: begin, autoCapitalize: "off", spellCheck: false, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return convertRomaji ? <KanaInput ime="hiragana" {...common} /> : <Input {...common} lang="ja" autoComplete="off" />;
};

const Typed = ({ prompt, a, convertRomaji }: { prompt: ReviewPrompt; a: Answering; convertRomaji: boolean }) => {
  const check = (event: FormEvent) => {
    event.preventDefault();
    a.check();
  };
  return (
    <form className="review-typed" onSubmit={check}>
      {prompt.facets.map((facet) => (
        <FacetInput key={facet.facet} facet={facet} value={typedFor(a.inputs, facet.facet)} convertRomaji={convertRomaji} disabled={a.answered !== null} onChange={(value) => a.type(facet.facet, value)} />
      ))}
      {!a.answered && (
        <Button variant="primary" type="submit" hotkey="Enter" disabled={a.busy}>
          Check
        </Button>
      )}
      {Object.entries(a.notes).map(([facet, note]) => !a.answered && <p key={facet} role="alert">{note}</p>)}
    </form>
  );
};

const Turn = ({ prompt }: { prompt: ReviewPrompt }) => {
  const { down, turn } = useFaceDown();
  const begin = useBegin();
  const turnAll = () => {
    begin();
    turn();
  };
  return prompt.answer === "tap" && <Button onClick={turnAll}>{down ? "Cards up" : "Cards down"}</Button>;
};

const Helps = ({ prompt, preferences, a }: { prompt: ReviewPrompt; preferences: Preferences; a: Answering }) => {
  const shown = shownByDefault(preferences.explanations, prompt.japaneseExplanation);
  const offers: [string, "hint" | "translation" | "explanation", boolean][] = [
    ["Hint", "hint", prompt.hint !== null],
    ["Translation", "translation", prompt.translationEn !== null && !shown.translation],
    ["Explanation", "explanation", prompt.japaneseExplanation !== null && !shown.explanation],
  ];
  return (
    <div className="review-more">
      {offers.map(([label, hint, offered]) => offered && !a.opened.includes(hint) && <Button key={hint} onClick={() => a.open(hint)}>{label}</Button>)}
      <Turn prompt={prompt} />
      <Button disabled={a.busy} onClick={a.reveal}>
        Show answer
      </Button>
    </div>
  );
};

const Meaning = ({ card }: { card: GrabCard }) => (
  <p>
    <b lang="ja">{card.pattern}</b> {card.meaning}
  </p>
);

const cardIn = (prompt: ReviewPrompt, id: StudyItemId | undefined) => prompt.cards.find((c) => c.studyItemId === id);

const Verdict = ({ prompt, answered: { response, taken } }: { prompt: ReviewPrompt; answered: Answered }) => {
  const target = cardIn(prompt, prompt.studyItemId);
  const wrong = response.passed ? undefined : cardIn(prompt, taken);
  return (
    <div role="status" className="review-verdict">
      <strong>{response.passed ? "Correct" : "Not quite"}</strong>
      {response.facets.map((f) => f.message && <p key={f.facet}>{f.message}</p>)}
      {wrong && <Meaning card={wrong} />}
      {target && <Meaning card={target} />}
    </div>
  );
};

const After = (props: { prompt: ReviewPrompt; preferences: Preferences; a: Answering; answered: Answered; flag: Flag; onDone: () => void }) => {
  const { prompt, preferences, a, answered, flag, onDone } = props;
  const flagged = flaggableFacet(answered.response, answered.revealed);
  const explained = shownByDefault(preferences.explanations, prompt.japaneseExplanation).explanation || a.opened.includes("explanation");
  return (
    <>
      <Verdict prompt={prompt} answered={answered} />
      <div className="review-after">
        <div className="review-more">
          {prompt.japaneseExplanation && !explained && <Button onClick={() => a.open("explanation")}>Explanation</Button>}
          {flagged && <FlagButton request={{ studyItemId: prompt.studyItemId, exampleId: prompt.exampleId, facet: flagged }} flag={flag} />}
        </div>
        <Button variant="primary" hotkey="Enter" onClick={onDone}>
          Next
        </Button>
      </div>
    </>
  );
};

const cardsOf = (prompt: ReviewPrompt, answered: Answered | null) => {
  const swept = answered?.response.passed ? answered.taken : undefined;
  return prompt.cards.map(({ studyItemId, pattern }) => (studyItemId === swept ? null : { id: studyItemId, pattern }));
};

type ReviewCardProps = { prompt: ReviewPrompt; preferences: Preferences; submit: Submit; title?: ReactNode; flag?: Flag; onDone: (result: SubmitResponse) => void };

export const ReviewCard = ({ prompt, preferences, submit, title, flag = flagAnswer, onDone }: ReviewCardProps) => {
  const a = useAnswering(prompt, preferences, submit);
  const { down } = useFaceDown();
  const { beside } = useHome();
  const typing = prompt.answer === "type" || down;
  const { answered } = a;
  const taking = typing || answered ? undefined : (id: string) => a.take(prompt.cards.find((c) => c.studyItemId === id)!.studyItemId);
  return (
    <MatScreen
      typing={typing && !answered}
      beside={beside}
      heading={title}
      sentence={<Asked prompt={prompt} a={a} preferences={preferences} />}
      mat={<Mat cards={cardsOf(prompt, answered)} onTake={taking} raised={answered ? prompt.studyItemId : undefined} faceDown={typing} />}
      panel={
        <div className="review-panel">
          {typing && <Typed prompt={prompt} a={a} convertRomaji={preferences.convertRomaji} />}
          {a.failed && <p role="alert">{a.failed}</p>}
          {answered ? (
            <After prompt={prompt} preferences={preferences} a={a} answered={answered} flag={flag} onDone={() => onDone(answered.response)} />
          ) : (
            <Helps prompt={prompt} preferences={preferences} a={a} />
          )}
        </div>
      }
    />
  );
};
