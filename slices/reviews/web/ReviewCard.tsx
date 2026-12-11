import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, Card, Input, KanaInput, Pill, Screen, useSwell } from "@ibbun/ui";
import type { DueResponse, Facet, Hint, ReviewPrompt, SubmitRequest, SubmitResponse } from "../contract.ts";
import { FlagButton, flagAnswer, flaggableFacet, type Flag } from "../flags/FlagButton.tsx";
import { notAnswers, shownByDefault, typedFor, type PromptFacet } from "./check.ts";

export type Submit = (request: SubmitRequest) => Promise<SubmitResponse>;
type Preferences = DueResponse["preferences"];
type Notes = Partial<Record<Facet, string>>;

const LABEL: Record<Facet, string> = { cloze: "Answer" };

/** The Example. Once answered, the gap is the right answer, coloured by how the Review went. */
const Sentence = ({ prompt, result }: { prompt: ReviewPrompt; result: SubmitResponse | null }) => {
  const { before, target, after } = prompt.sentence;
  return (
    <p className="jp sentence" lang="ja">
      {before}
      {result ? <strong className={result.passed ? "answer answer--right" : "answer answer--miss"}>{target}</strong> : <span aria-label="blank">＿＿＿</span>}
      {after}
    </p>
  );
};

/** A line of text that is there only when `show` says so and the Example has the text. */
const Line = ({ text, show, lang }: { text: string | null; show: boolean; lang: "en" | "ja" }) =>
  show && text ? (
    <p lang={lang} className={lang === "ja" ? "jp" : undefined}>
      {text}
    </p>
  ) : null;

const FacetInput = (props: { facet: PromptFacet; value: string; convertRomaji: boolean; disabled: boolean; autoFocus: boolean; onChange: (value: string) => void }) => {
  const { facet, value, convertRomaji, disabled, autoFocus, onChange } = props;
  const common = { "aria-label": LABEL[facet.facet], value, disabled, autoFocus, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return convertRomaji ? <KanaInput ime="hiragana" {...common} /> : <Input {...common} lang="ja" />;
};

const FacetField = (props: { facet: PromptFacet; value: string; note?: string; convertRomaji: boolean; disabled: boolean; autoFocus: boolean; onChange: (value: string) => void }) => {
  const { note, ...input } = props;
  return (
    <div>
      <FacetInput {...input} />
      {note && <p role="alert">{note}</p>}
    </div>
  );
};

const Info = ({ result }: { result: SubmitResponse }) => (
  <div role="status">
    <p>
      <Pill ink={result.passed}>{result.passed ? "Correct" : "Not quite"}</Pill>
    </p>
    {result.facets.map((f) => (
      <p key={f.facet}>
        {LABEL[f.facet]}: {f.outcome === "pass" ? "correct" : "wrong"}
        {f.message ? ` — ${f.message}` : ""}
      </p>
    ))}
  </div>
);

/** The tries kept for a facet: none until one is refused. */
const triedOf = (attempts: Partial<Record<Facet, string[]>>, facet: Facet): string[] => {
  const { [facet]: tried = [] } = attempts;
  return tried;
};

/** The state of one Review: what is typed, what was tried before, what was opened, and the result. A right answer sends `swell`. */
const useAnswering = (prompt: ReviewPrompt, preferences: Preferences, submit: Submit, swell: () => void) => {
  const started = useRef(Date.now());
  const attempts = useRef<Partial<Record<Facet, string[]>>>({});
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Notes>({});
  const [opened, setOpened] = useState<Hint[]>([]);
  const [answered, setAnswered] = useState<{ response: SubmitResponse; revealed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (reveal: boolean) => {
    setBusy(true);
    const facets = prompt.facets.map((f) => ({ facet: f.facet, input: typedFor(inputs, f.facet), attempts: triedOf(attempts.current, f.facet) }));
    const response = await submit({ studyItemId: prompt.studyItemId, exampleId: prompt.exampleId, facets, hintsOpened: opened, revealed: reveal, timeToAnswerMs: Date.now() - started.current });
    if (response.passed) swell();
    setAnswered({ response, revealed: reveal });
  };

  /** Not an answer, or an alternate's nudge: the try is kept in attempts[], never graded, and the field is cleared to try again. */
  const refuse = (refused: ReturnType<typeof notAnswers>) => {
    setNotes(Object.fromEntries(refused.map((r) => [r.facet, r.note])));
    for (const r of refused) attempts.current[r.facet] = [...triedOf(attempts.current, r.facet), r.input];
    setInputs((now) => ({ ...now, ...Object.fromEntries(refused.map((r) => [r.facet, ""])) }));
  };

  const check = (event: FormEvent) => {
    event.preventDefault();
    const refused = notAnswers(prompt.facets, inputs, preferences.convertRomaji);
    if (refused.length === 0) void send(false);
    else refuse(refused);
  };

  return {
    inputs,
    notes,
    opened,
    result: answered === null ? null : answered.response,
    revealed: answered !== null && answered.revealed,
    busy,
    check,
    reveal: () => void send(true),
    type: (facet: Facet, value: string) => setInputs((now) => ({ ...now, [facet]: value })),
    open: (hint: Hint) => setOpened((now) => (now.includes(hint) ? now : [...now, hint])),
  };
};

/** The actions beyond Check: open a hint or a line, or give up and see the answer. */
const Helps = (props: { prompt: ReviewPrompt; preferences: Preferences; busy: boolean; open: (hint: Hint) => void; reveal: () => void }) => {
  const { prompt, preferences, busy, open, reveal } = props;
  const shown = shownByDefault(preferences.explanations);
  return (
    <div className="review-more">
      {prompt.hint && <Button onClick={() => open("hint")}>Hint</Button>}
      {!shown.translation && <Button onClick={() => open("translation")}>Translation</Button>}
      {!shown.explanation && <Button onClick={() => open("explanation")}>Explanation</Button>}
      <Button variant="loud" disabled={busy} onClick={reveal}>
        Show answer
      </Button>
    </div>
  );
};

/** The actions beyond Next: the Explanation while it is still closed, and the flag after a typed miss. */
const AfterHelps = ({ prompt, result, revealed, flag, onExplain }: { prompt: ReviewPrompt; result: SubmitResponse; revealed: boolean; flag: Flag; onExplain?: () => void }) => {
  const flagged = flaggableFacet(result, revealed);
  return (
    <div className="review-more">
      {prompt.japaneseExplanation && onExplain && <Button onClick={onExplain}>Explanation</Button>}
      {flagged && <FlagButton request={{ studyItemId: prompt.studyItemId, exampleId: prompt.exampleId, facet: flagged }} flag={flag} />}
    </div>
  );
};

/** How many Reviews of a run are left, given how this card went. Whoever runs the cards owns it. */
export type Count = { of: number; left: (result: SubmitResponse | null) => number };

type ReviewCardProps = { prompt: ReviewPrompt; preferences: Preferences; submit: Submit; count: Count; title?: ReactNode; flag?: Flag; onDone: (result: SubmitResponse) => void };

/**
 * One Review on Tide's sea. The sentence and the answer field are in the sky, Check and then Next in the seabed, and the
 * Reviews left on the surface. The first graded submission is final: there is no Undo.
 */
export const ReviewCard = ({ prompt, preferences, submit, count, title, flag = flagAnswer, onDone }: ReviewCardProps) => {
  const a = useAnswering(prompt, preferences, submit, useSwell());
  const form = useId();
  const shown = shownByDefault(preferences.explanations);
  const explained = shown.explanation || a.opened.includes("explanation");
  const result = a.result;
  const left = count.left(result);
  return (
    <Screen
      water={{ low: 0.36, high: 0.56, at: left / count.of }}
      surface={<span className="review-left">{left}</span>}
      sky={
        <>
          {title}
          <Card className="review-card">
            <form id={form} onSubmit={a.check}>
              <Sentence prompt={prompt} result={result} />
              <Line text={prompt.translationEn} show={shown.translation || a.opened.includes("translation") || result !== null} lang="en" />
              <Line text={prompt.japaneseExplanation} show={explained} lang="ja" />
              <Line text={prompt.hint} show={a.opened.includes("hint")} lang="en" />
              {prompt.facets.map((facet, i) => (
                <FacetField
                  key={facet.facet}
                  autoFocus={i === 0}
                  facet={facet}
                  value={typedFor(a.inputs, facet.facet)}
                  note={a.notes[facet.facet]}
                  convertRomaji={preferences.convertRomaji}
                  disabled={result !== null}
                  onChange={(value) => a.type(facet.facet, value)}
                />
              ))}
            </form>
            {result && <Info result={result} />}
          </Card>
        </>
      }
      seabed={
        result ? (
          <Button variant="primary" hotkey="Enter" onClick={() => onDone(result)}>
            Next
          </Button>
        ) : (
          <Button variant="primary" type="submit" form={form} hotkey="Enter" disabled={a.busy}>
            Check
          </Button>
        )
      }
      secondary={
        result ? (
          <AfterHelps prompt={prompt} result={result} revealed={a.revealed} flag={flag} onExplain={explained ? undefined : () => a.open("explanation")} />
        ) : (
          <Helps prompt={prompt} preferences={preferences} busy={a.busy} open={a.open} reveal={a.reveal} />
        )
      }
    />
  );
};
