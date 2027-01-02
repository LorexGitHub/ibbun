import type { FormEvent, ReactNode } from "react";
import { Button, Filled, Gap, Input, KanaInput, ReadingCard, useHome } from "@ibbun/ui";
import type { StudyItemId } from "@ibbun/shared";
import type { Facet, GrabCard, ReviewPrompt, SubmitResponse } from "../contract.ts";
import { FlagButton, flagAnswer, flaggableFacet, type Flag } from "../flags/FlagButton.tsx";
import { useAnswering, type Answered, type Answering, type Preferences, type Submit } from "./answering.ts";
import { shownByDefault, typedFor, type PromptFacet } from "./check.ts";
import { useFaceDown } from "./face-down.tsx";
import { useFlight, useLeaving } from "./flight.ts";
import { LaidCards } from "./LaidCards.tsx";
import { useBegin } from "./begin.ts";
import { message, rich, t } from "./words.ts";

export type { Submit } from "./answering.ts";

const LABEL = { cloze: "Answer" } as const satisfies Record<Facet, string>;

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

const Asked = ({ prompt, a, preferences, filled }: { prompt: ReviewPrompt; a: Answering; preferences: Preferences; filled: boolean }) => {
  const { before, target, after } = prompt.sentence;
  const lines = linesOf(prompt, a, preferences);
  return (
    <ReadingCard translation={lines.length > 0 && lines.map(({ text, lang }) => <p key={text} lang={lang}>{text}</p>)}>
      {before}
      {filled && a.answered ? <Filled verdict={a.answered.response.passed ? "right" : "miss"}>{target}</Filled> : <Gap />}
      {after}
    </ReadingCard>
  );
};

const FacetInput = (props: { facet: PromptFacet; value: string; convertRomaji: boolean; placeholder: string; onChange: (value: string) => void }) => {
  const { facet, value, convertRomaji, placeholder, onChange } = props;
  const { resting } = useHome();
  const begin = useBegin();
  const common = { "aria-label": t(LABEL[facet.facet]), value, placeholder, autoFocus: !resting, onFocus: begin, autoCapitalize: "off", spellCheck: false, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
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
        <FacetInput key={facet.facet} facet={facet} value={typedFor(a.inputs, facet.facet)} convertRomaji={convertRomaji} placeholder={prompt.answer === "type" ? t("Type it: you know this one") : t("Type the missing part")} onChange={(value) => a.type(facet.facet, value)} />
      ))}
      <Button variant="primary" type="submit" hotkey="Enter" disabled={a.busy}>
        {t("Check")}
      </Button>
      {Object.entries(a.notes).map(([facet, note]) => <p key={facet} role="alert">{message(note)}</p>)}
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
  return prompt.answer === "tap" && <Button onClick={turnAll}>{down ? t("Cards up") : t("Cards down")}</Button>;
};

const Helps = ({ prompt, preferences, a }: { prompt: ReviewPrompt; preferences: Preferences; a: Answering }) => {
  const shown = shownByDefault(preferences.explanations, prompt.japaneseExplanation);
  const offers: [string, "hint" | "translation" | "explanation", boolean][] = [
    [t("Hint"), "hint", prompt.hint !== null],
    [t("Translation"), "translation", prompt.translationEn !== null && !shown.translation],
    [t("Explanation"), "explanation", prompt.japaneseExplanation !== null && !shown.explanation],
  ];
  return (
    <div className="review-more">
      {offers.map(([label, hint, offered]) => offered && !a.opened.includes(hint) && <Button key={hint} onClick={() => a.open(hint)}>{label}</Button>)}
      <Turn prompt={prompt} />
      <Button disabled={a.busy} onClick={a.reveal}>
        {t("Show answer")}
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

const Said = ({ passed, target }: { passed: boolean; target: GrabCard | undefined }) => {
  if (passed) return <strong>{t("Right.")}</strong>;
  return <strong>{target ? rich("It was {pattern}.", { pattern: <span lang="ja">{target.pattern}</span> }) : t("Not quite.")}</strong>;
};

const MissedWith = ({ prompt, taken, typed }: { prompt: ReviewPrompt; taken: StudyItemId | undefined; typed: string }) => {
  const card = cardIn(prompt, taken);
  if (card) return <Meaning card={card} />;
  return typed !== "" && <p>{rich("You typed {typed}", { typed: <b lang="ja">{typed}</b> })}</p>;
};

const Verdict = ({ prompt, answered: { response, revealed, taken }, typed }: { prompt: ReviewPrompt; answered: Answered; typed: string }) => {
  const target = cardIn(prompt, prompt.studyItemId);
  return (
    <div role="status" className="review-verdict">
      <Said passed={response.passed} target={target} />
      {response.facets.map((f) => f.message && <p key={f.facet}>{f.message}</p>)}
      {!response.passed && !revealed && <MissedWith prompt={prompt} taken={taken} typed={typed} />}
      {target && <Meaning card={target} />}
    </div>
  );
};

type Done = { prompt: ReviewPrompt; preferences: Preferences; a: Answering; answered: Answered; flag: Flag; leaving: boolean; onNext: () => void };

const After = ({ prompt, preferences, a, answered, flag, leaving, onNext }: Done) => {
  const flagged = flaggableFacet(answered.response, answered.revealed);
  const explained = shownByDefault(preferences.explanations, prompt.japaneseExplanation).explanation || a.opened.includes("explanation");
  return (
    <div className="review-after">
      <Verdict prompt={prompt} answered={answered} typed={typedFor(a.inputs, "cloze")} />
      <div className="review-more">
        {prompt.japaneseExplanation && !explained && <Button onClick={() => a.open("explanation")}>{t("Explanation")}</Button>}
        {flagged && <FlagButton request={{ studyItemId: prompt.studyItemId, exampleId: prompt.exampleId, facet: flagged }} flag={flag} />}
      </div>
      <Button variant="primary" hotkey="Enter" disabled={leaving} onClick={onNext}>
        {t("Next")}
      </Button>
    </div>
  );
};

const Before = ({ prompt, preferences, a, typing }: { prompt: ReviewPrompt; preferences: Preferences; a: Answering; typing: boolean }) => {
  const { beside } = useHome();
  return (
    <>
      {typing && <Typed prompt={prompt} a={a} convertRomaji={preferences.convertRomaji} />}
      {a.failed && <p role="alert">{message(a.failed)}</p>}
      <Helps prompt={prompt} preferences={preferences} a={a} />
      {beside && <div className="review-beside">{beside}</div>}
    </>
  );
};

const Progress = ({ at }: { at: number }) => (
  <div className="review-progress" aria-hidden="true">
    <i style={{ scale: `${at} 1` }} />
  </div>
);

const marked = (is: boolean) => is || undefined;

type ReviewCardProps = {
  prompt: ReviewPrompt;
  preferences: Preferences;
  submit: Submit;
  title?: ReactNode;
  progress?: number;
  flag?: Flag;
  onDone: (result: SubmitResponse) => void;
};

export const ReviewCard = ({ prompt, preferences, submit, title, progress, flag = flagAnswer, onDone }: ReviewCardProps) => {
  const a = useAnswering(prompt, preferences, submit);
  const { down } = useFaceDown();
  const { resting } = useHome();
  const { answered } = a;
  const typed = prompt.answer === "type" || down;
  const typing = typed && !answered;
  const { screen, landed, filled } = useFlight(answered, typed);
  const { leaving, leave } = useLeaving(() => answered && onDone(answered.response));
  return (
    <div ref={screen} className="mat-screen review-play" data-resting={marked(resting)} data-field={marked(typing)} data-leaving={marked(leaving)}>
      <header className="review-head">
        <div className="review-title">{title}</div>
        {progress !== undefined && <Progress at={progress} />}
      </header>
      <div className="review-sentence">
        <Asked prompt={prompt} a={a} preferences={preferences} filled={filled} />
      </div>
      <LaidCards prompt={prompt} answered={answered} landed={landed} down={typing} onTake={typed || answered ? undefined : a.take} />
      <div className="review-panel" key={answered ? "after" : "before"}>
        {answered ? (
          <After prompt={prompt} preferences={preferences} a={a} answered={answered} flag={flag} leaving={leaving} onNext={leave} />
        ) : (
          <Before prompt={prompt} preferences={preferences} a={a} typing={typing} />
        )}
      </div>
    </div>
  );
};
