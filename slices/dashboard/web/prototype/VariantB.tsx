import { Button, buttonClass, KanaInput, useSwell, useWater } from "@ibbun/ui";
import { useState, type FormEvent } from "react";
import { comesDueIn } from "../steps.ts";
import { Levels, PhoneFooter, type Prompt, type VariantProps } from "./shared.tsx";

const kanaOnly = /^[ぁ-んー]+$/;
const SAMPLE: Prompt = { exampleId: "sample", sentence: { before: "私は猫", target: "も", after: "好きです。" }, translationEn: "I like cats too.", hint: null };

export const VariantB = ({ today, prompts }: VariantProps) => {
  const { due, unread, batchSize, streakDays, levels, nextDue } = today;
  const prompt = prompts.find((p) => kanaOnly.test(p.sentence.target)) ?? prompts[0] ?? SAMPLE;
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<"right" | "miss" | null>(null);
  const [hint, setHint] = useState(false);
  const swell = useSwell();
  const asking = due > 0;
  const left = asking && result ? due - 1 : due;
  useWater({ low: 0.3, high: 0.5, at: Math.min(left, 30) / 30 });
  const check = (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    const right = typed.trim().replace(/n$/, "ん") === prompt.sentence.target;
    if (right) swell();
    setResult(right ? "right" : "miss");
  };
  const answered = result === "right" ? "Correct." : "Not quite. It comes back at the end.";
  const opening = `Your first of ${due} ${due === 1 ? "Review" : "Reviews"}.`;
  const resting = nextDue ? `Nothing is due. Reviews start again ${comesDueIn(nextDue, new Date())}.` : "Learn your first batch, and sentences like this one open up.";
  const lead = !asking ? resting : result ? answered : opening;
  const number = <span className="pb-left">{left}</span>;
  const others = (
    <>
      {unread.next && <a className={buttonClass()} href={`/reading/texts/${unread.next.id}`}>Read episode {unread.next.episode}</a>}
      {asking && <a className={buttonClass()} href="/learn">Learn {batchSize} new</a>}
    </>
  );
  return (
    <div className="tide-screen pt pb">
      <div className="pt-sky">
        <div data-tide="sky">
          <h1 className="pb-lead" data-result={result ?? undefined} aria-live="polite">
            {lead}
            {!result && streakDays > 0 && <span> {streakDays} {streakDays === 1 ? "day" : "days"} in a row.</span>}
          </h1>
          <form id="pb" onSubmit={check} className="pb-sentence" lang="ja">
            {prompt.sentence.before}
            {asking && !result ? (
              <span className="pb-blank" style={{ width: `${Math.max(3, prompt.sentence.target.length + 1)}em` }}>
                <KanaInput ime="hiragana" aria-label="Answer" value={typed} onChange={(e) => setTyped(e.target.value)} />
              </span>
            ) : (
              <mark data-result={result ?? "known"}>{prompt.sentence.target}</mark>
            )}
            {prompt.sentence.after}
          </form>
          <p className="pb-en">{prompt.translationEn}</p>
          {asking && !result && prompt.hint && (hint ? <p className="pb-hint">{prompt.hint}</p> : <button type="button" className="pb-hint" onClick={() => setHint(true)}>Hint</button>)}
          {result === "miss" && <p className="pb-hint">You typed <span lang="ja">{typed}</span></p>}
          <div className="pt-phone-more">{others}<Levels levels={levels} /></div>
          <PhoneFooter />
        </div>
      </div>
      <div className="pt-bed" data-tide="seabed">
        <div className="pt-actions">
          {!asking && <a className={buttonClass({ variant: "primary", big: true })} href="/learn">Learn {batchSize} new <span aria-hidden>→</span></a>}
          {asking && !result && <Button variant="primary" big type="submit" form="pb" hotkey="Enter">Check</Button>}
          {asking && result && <a className={buttonClass({ variant: "primary", big: true })} href="/reviews">{left > 0 ? `Next, ${left} left` : "Finish"} <span aria-hidden>→</span></a>}
          <div className="pt-wide">{others}</div>
        </div>
        <div className="pt-wide"><Levels levels={levels} /></div>
      </div>
      {due > 0 && (
        <>
          <div className="tide-surface tide-dry" aria-hidden="true">{number}</div>
          <div className="tide-surface tide-wet" aria-hidden="true">{number}</div>
        </>
      )}
    </div>
  );
};
