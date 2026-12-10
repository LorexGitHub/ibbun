import { useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "react-router";
import { Attribution, Button, buttonClass, Furigana, Pill, pillClass, Screen } from "@ibbun/ui";
import type { GrammarMark, LookupRequest, LookupView, Run, SentenceView, TextView } from "../contract.ts";
import { levelName } from "./EpisodeList.tsx";
import { reachedEnd, readingWater, scrollToDry, shareOf, type Scrolled } from "./tide.ts";
import "./reading.css";

type WordId = NonNullable<Run["wordId"]>;
type WordRun = Run & { wordId: WordId };
type Target = Pick<LookupRequest, "kind" | "targetId">;
type Tap = (target: Target, word: HTMLElement) => void;

const isWord = (run: Run): run is WordRun => run.wordId !== null;

/** Each Word of the text once, in the order the Learner meets them. */
export const wordsOf = (text: TextView): WordRun[] => {
  const runs = text.sentences.flatMap((s) => s.runs).filter(isWord);
  return runs.filter((run, i) => runs.findIndex((other) => other.wordId === run.wordId) === i);
};

/** A Grammar Point's runs together, or a single run outside any. */
export type Piece = { grammar: GrammarMark; runs: Run[] } | { grammar: null; runs: [Run] };

/** Adjacent runs of one Grammar Point become one piece, so a pattern is one tap target. */
export const piecesOf = (runs: Run[]): Piece[] =>
  runs.reduce<Piece[]>((pieces, run) => {
    const last = pieces.at(-1);
    if (run.grammar && last?.grammar?.id === run.grammar.id) last.runs.push(run);
    else pieces.push(run.grammar ? { grammar: run.grammar, runs: [run] } : { grammar: null, runs: [run] });
    return pieces;
  }, []);

const RunText = ({ run, furigana }: { run: Run; furigana: boolean }) => (
  <Furigana segments={[{ text: run.text, ...(run.reading && { reading: run.reading }) }]} readings={furigana} />
);

const PieceView = ({ piece, furigana, onTap }: { piece: Piece; furigana: boolean; onTap: Tap }) => {
  if (piece.grammar) {
    const { id, kind } = piece.grammar;
    return (
      <button type="button" className={`grammar grammar-${kind}`} data-grammar={kind} onClick={(e) => onTap({ kind: "grammar_point", targetId: id }, e.currentTarget)}>
        {piece.runs.map((run, i) => (
          <RunText key={i} run={run} furigana={furigana} />
        ))}
      </button>
    );
  }
  const [run] = piece.runs;
  return isWord(run) ? (
    <button type="button" className="word" onClick={(e) => onTap({ kind: "word", targetId: run.wordId }, e.currentTarget)}>
      <RunText run={run} furigana={furigana} />
    </button>
  ) : (
    <RunText run={run} furigana={furigana} />
  );
};

const Switch = ({ label, on, onFlip }: { label: string; on: boolean; onFlip: (on: boolean) => void }) => (
  <button type="button" className={pillClass(on)} aria-pressed={on} onClick={() => onFlip(!on)}>
    {label}
  </button>
);

/** The gloss rides in the seabed, so the water rises just enough to carry it (ADR 0024). */
const Gloss = ({ lookup, glossRef, onClose }: { lookup: LookupView; glossRef: RefObject<HTMLElement | null>; onClose: () => void }) => (
  <aside ref={glossRef} role="status" aria-label="Lookup" className="reader-lookup">
    {lookup.kind === "word" ? (
      <>
        <strong lang="ja">{lookup.label}</strong>
        {lookup.reading && <span lang="ja"> {lookup.reading}</span>} <Pill>{lookup.level === null ? "No level" : lookup.level}</Pill>
        <p>{lookup.meanings.join("; ")}</p>
      </>
    ) : (
      <>
        <strong lang="ja">{lookup.pattern}</strong>
        <p>{lookup.meaning}</p>
        {lookup.formation.length > 0 && <p lang="ja">{lookup.formation.join(" / ")}</p>}
        <div className="reader-lookup-links">
          <Link to={`/browse/items/${lookup.id}`}>Open Grammar Point</Link>
          {!lookup.met && (
            <Link className={buttonClass({ variant: "primary" })} to={`/learn?now=${encodeURIComponent(lookup.id)}`}>
              Learn now
            </Link>
          )}
        </div>
      </>
    )}
    <Button variant="secondary" onClick={onClose}>
      Close
    </Button>
  </aside>
);

const WordList = ({ words, furigana, onTap }: { words: WordRun[]; furigana: boolean; onTap: Tap }) => (
  <aside aria-label="Words" className="reader-words">
    <h2>Words</h2>
    {words.length === 0 && <p>This text has no Words to look up.</p>}
    <ul>
      {words.map((run) => (
        <li key={run.wordId}>
          <PieceView piece={{ grammar: null, runs: [{ ...run, grammar: null }] }} furigana={furigana} onTap={onTap} />
        </li>
      ))}
    </ul>
  </aside>
);

/** One Sentence; its English stays hidden until the Learner asks for it. */
const SentenceLine = ({ sentence, furigana, onTap }: { sentence: SentenceView; furigana: boolean; onTap: Tap }) => {
  const [shown, setShown] = useState(false);
  return (
    <li>
      <span lang="ja">
        {piecesOf(sentence.runs).map((piece, i) => (
          <PieceView key={i} piece={piece} furigana={furigana} onTap={onTap} />
        ))}
      </span>
      {sentence.translation !== null && (
        <>
          <button type="button" className="translate" aria-expanded={shown} onClick={() => setShown(!shown)}>
            {shown ? "Hide translation" : "Show translation"}
          </button>
          {shown && <em>{sentence.translation}</em>}
        </>
      )}
    </li>
  );
};

/** What ends a text: `read` marks it read and answers with the next Unread text (null when there is none); `back` is the way out. */
export type Finish = {
  read: () => Promise<string | null>;
  back: { to: string; label: string };
};

type Marked = { state: "saving" } | { state: "failed" } | { state: "saved"; next: string | null };

/** The ending. Reaching it marks the text read, which is what decides whether a next Unread text is offered. */
const Ending = ({ finish, reached }: { finish: Finish; reached: boolean }) => {
  const [marked, setMarked] = useState<Marked>({ state: "saving" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!reached) return;
    let live = true;
    finish.read().then(
      (next) => live && setMarked({ state: "saved", next }),
      () => live && setMarked({ state: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [reached, attempt]);
  return (
    <footer className="reader-end">
      <p className="reader-owari" lang="ja">
        おわり
      </p>
      <p>Read. Nothing here is graded</p>
      {marked.state === "failed" && (
        <p role="alert">
          That you read this could not be saved.{" "}
          <Button
            variant="secondary"
            onClick={() => {
              setMarked({ state: "saving" });
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </Button>
        </p>
      )}
      <div className="reader-done">
        {marked.state === "saved" && marked.next && (
          <Link className={buttonClass({ variant: "primary", big: true })} to={`/reading/texts/${marked.next}`}>
            Next Unread →
          </Link>
        )}
        <Link className={buttonClass({ variant: "secondary" })} to={finish.back.to}>
          {finish.back.label}
        </Link>
      </div>
    </footer>
  );
};

const scrolledOf = (el: HTMLElement): Scrolled => ({
  top: el.scrollTop,
  height: el.scrollHeight,
  visible: el.clientHeight,
});

/** How far the Learner has read and whether the ending is in reach, kept up to date as the text scrolls or the window changes. */
const useScrolled = (ref: RefObject<HTMLElement | null>) => {
  const [read, setRead] = useState({ share: 0, end: false });
  useEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const scrolled = scrolledOf(el);
      setRead({ share: shareOf(scrolled), end: reachedEnd(scrolled) });
    };
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      removeEventListener("resize", measure);
    };
  }, [ref]);
  return read;
};

/** Once a gloss is up, a tapped word that the water would cover scrolls back onto dry land. */
const useDryLand = (scroller: RefObject<HTMLElement | null>, gloss: RefObject<HTMLElement | null>, tapped: RefObject<HTMLElement | null>, lookup: LookupView | null) => {
  useEffect(() => {
    if (!lookup || !tapped.current || !gloss.current) return;
    const delta = scrollToDry({
      wordBottom: tapped.current.getBoundingClientRect().bottom,
      glossTop: gloss.current.getBoundingClientRect().top,
    });
    if (delta > 0)
      scroller.current!.scrollBy({
        top: delta,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
  }, [lookup]);
};

/**
 * A text read as a session (batch-text.md#reading-screen): a Batch Text, Practice Text or Reading Passage.
 * Nothing in it is graded. The text stays dry above a low band that rises a little as the Learner reads (ADR 0024);
 * a tap on a Grammar Point or a Word is a Lookup whose gloss rides in the seabed, and the water rises to carry it.
 * Furigana and the word list are switches in the header; each Sentence's English is its own tap.
 */
export const TextReader = ({ text, onLookup, finish }: { text: TextView; onLookup: (request: LookupRequest) => Promise<LookupView>; finish: Finish }) => {
  const [furigana, setFurigana] = useState(true);
  const [wordList, setWordList] = useState(false);
  const [lookup, setLookup] = useState<LookupView | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const gloss = useRef<HTMLElement>(null);
  const tapped = useRef<HTMLElement | null>(null);
  const { share, end } = useScrolled(scroller);
  useDryLand(scroller, gloss, tapped, lookup);
  const tap: Tap = (target, word) => {
    tapped.current = word;
    void onLookup({ ...target, passageId: text.passageId }).then(setLookup);
  };
  return (
    <Screen
      water={readingWater(share)}
      sky={
        <article className="reader" data-words={wordList}>
          <header className="reader-head">
            <div>
              <h1 lang="ja">{text.title}</h1>
              {text.episode && (
                <p>
                  Episode {text.episode.number} · {levelName(text.episode.level)}
                </p>
              )}
            </div>
            <div role="group" aria-label="Reader" className="reader-switches">
              <Switch label="Furigana" on={furigana} onFlip={setFurigana} />
              <Switch label="Words" on={wordList} onFlip={setWordList} />
            </div>
          </header>
          <div className="reader-scroll tide-scroll" ref={scroller}>
            <div className="reader-body">
              <div className="reader-text">
                <ol>
                  {text.sentences.map((sentence) => (
                    <SentenceLine key={sentence.id} sentence={sentence} furigana={furigana} onTap={tap} />
                  ))}
                </ol>
                <Attribution credits={text.credits} />
                <Ending finish={finish} reached={end} />
              </div>
              {wordList && <WordList words={wordsOf(text)} furigana={furigana} onTap={tap} />}
            </div>
          </div>
        </article>
      }
      seabed={lookup && <Gloss lookup={lookup} glossRef={gloss} onClose={() => setLookup(null)} />}
    />
  );
};
