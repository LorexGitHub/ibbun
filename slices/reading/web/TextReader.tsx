import { createContext, useContext, useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Link } from "react-router";
import { Attribution, Button, buttonClass, Furigana, Pill, pillClass, Screen } from "@ibbun/ui";
import type { ConfidenceLevel, GrammarMark, LookupRequest, LookupView, MarkRequest, Run, SentenceView, TextView } from "../contract.ts";
import { levelName } from "./EpisodeList.tsx";
import { reachedEnd, readingWater, scrollToDry, shareOf, type Scrolled } from "./tide.ts";
import "./reading.css";

type WordId = NonNullable<Run["wordId"]>;
type WordRun = Run & { wordId: WordId };
type Target = Pick<LookupRequest, "kind" | "targetId">;
type Tap = (target: Target, word: HTMLElement) => void;
type WordLookup = Extract<LookupView, { kind: "word" }>;

const isWord = (run: Run): run is WordRun => run.wordId !== null;

export const wordsOf = (text: TextView): WordRun[] => {
  const runs = text.sentences.flatMap((s) => s.runs).filter(isWord);
  return runs.filter((run, i) => runs.findIndex((other) => other.wordId === run.wordId) === i);
};

export type Piece = { grammar: GrammarMark; runs: Run[] } | { grammar: null; runs: [Run] };

const sameHit = (a: GrammarMark, b: GrammarMark) => a.id === b.id && a.occurrence === b.occurrence;

export const piecesOf = (runs: Run[]): Piece[] =>
  runs.reduce<Piece[]>((pieces, run) => {
    const last = pieces.at(-1);
    if (run.grammar && last?.grammar && sameHit(last.grammar, run.grammar)) last.runs.push(run);
    else pieces.push(run.grammar ? { grammar: run.grammar, runs: [run] } : { grammar: null, runs: [run] });
    return pieces;
  }, []);

type Verdict = MarkRequest["mark"];

type Marking = {
  lookupOnce: (target: Target) => Promise<LookupView>;
  verdictOf: (hit: GrammarMark) => Verdict | null;
  mark: ((hit: GrammarMark, verdict: Verdict) => Promise<void>) | null;
};

const MarkingContext = createContext<Marking | null>(null);

const useMarking = () => {
  const marking = useContext(MarkingContext);
  if (!marking) throw new Error("a text is read inside a TextReader");
  return marking;
};

const RunText = ({ run, furigana }: { run: Run; furigana: boolean }) => (
  <Furigana segments={[{ text: run.text, ...(run.reading && { reading: run.reading }) }]} readings={furigana} />
);

type Shown = { state: "loading" } | { state: "failed" } | { state: "ready"; lookup: LookupView };

const VERDICTS: { verdict: Verdict; glyph: string; label: string }[] = [
  { verdict: "understood", glyph: "✓", label: "Understood" },
  { verdict: "not_understood", glyph: "✗", label: "Not understood" },
];

const Verdicts = ({ hit }: { hit: GrammarMark }) => {
  const { mark, verdictOf } = useMarking();
  const [failed, setFailed] = useState(false);
  if (!mark) return null;
  const current = verdictOf(hit);
  const save = (verdict: Verdict) => {
    setFailed(false);
    mark(hit, verdict).catch(() => setFailed(true));
  };
  return (
    <div className="hit-verdicts">
      {VERDICTS.map(({ verdict, glyph, label }) => (
        <button key={verdict} type="button" className="hit-verdict" data-verdict={verdict} aria-pressed={current === verdict} aria-label={label} onClick={() => save(verdict)}>
          {glyph}
        </button>
      ))}
      {failed && <p role="alert">That could not be saved.</p>}
    </div>
  );
};

const PopoverBody = ({ shown, hit }: { shown: Shown; hit: GrammarMark | null }) => {
  if (shown.state === "loading") return <p>…</p>;
  if (shown.state === "failed") return <p role="alert">This did not load.</p>;
  const { lookup } = shown;
  if (lookup.kind === "word")
    return (
      <>
        <strong lang="ja">{lookup.label}</strong>
        {lookup.reading && <span lang="ja"> {lookup.reading}</span>}
        <p>{lookup.meanings.join("; ")}</p>
      </>
    );
  return (
    <>
      <strong lang="ja">{lookup.pattern}</strong>
      <p>{lookup.meaning}</p>
      {lookup.formation.length > 0 && <p lang="ja">{lookup.formation.join(" / ")}</p>}
      {hit && <Verdicts hit={hit} />}
      <div className="hit-links">
        <Link to={`/browse/items/${lookup.id}`}>Open Grammar Point</Link>
        {!lookup.met && (
          <Link className={buttonClass({ variant: "primary" })} to={`/learn?now=${encodeURIComponent(lookup.id)}`}>
            Learn now
          </Link>
        )}
      </div>
    </>
  );
};

const useShown = (open: boolean, target: Target): Shown => {
  const { lookupOnce } = useMarking();
  const [shown, setShown] = useState<Shown>({ state: "loading" });
  useEffect(() => {
    if (!open) return;
    let live = true;
    lookupOnce(target).then(
      (lookup) => live && setShown({ state: "ready", lookup }),
      () => live && setShown({ state: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [open]);
  return shown;
};

const useOpen = () => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = hovered || focused;
  const handlers = {
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
    onFocus: () => setFocused(true),
    onBlur: (e: FocusEvent<HTMLElement>) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !open) return;
      e.stopPropagation();
      setHovered(false);
      setFocused(false);
    },
  };
  return { open, handlers, press: () => setFocused(true) };
};

const Hit = ({ target, hit, className, children }: { target: Target; hit: GrammarMark | null; className: string; children: ReactNode }) => {
  const { verdictOf } = useMarking();
  const { open, handlers, press } = useOpen();
  const shown = useShown(open, target);
  const popover = useId();
  const verdict = hit && verdictOf(hit);
  return (
    <span className="hit" {...handlers}>
      <button
        type="button"
        className={verdict ? `${className} mark-${verdict}` : className}
        {...(hit && { "data-grammar": hit.kind })}
        {...(verdict && { "data-mark": verdict })}
        aria-describedby={open ? popover : undefined}
        onClick={press}
      >
        {children}
      </button>
      {open && (
        <span id={popover} role={hit ? "dialog" : "tooltip"} aria-label={hit ? "Grammar Point" : "Word"} className="hit-pop">
          <PopoverBody shown={shown} hit={hit} />
        </span>
      )}
    </span>
  );
};

const PieceView = ({ piece, furigana, onTap }: { piece: Piece; furigana: boolean; onTap?: Tap }) => {
  if (piece.grammar) {
    const hit = piece.grammar;
    return (
      <Hit target={{ kind: "grammar_point", targetId: hit.id }} hit={hit} className={`grammar grammar-${hit.kind}`}>
        {piece.runs.map((run, i) => (
          <RunText key={i} run={run} furigana={furigana} />
        ))}
      </Hit>
    );
  }
  const [run] = piece.runs;
  if (!isWord(run)) return <RunText run={run} furigana={furigana} />;
  return onTap ? (
    <button type="button" className="word" onClick={(e) => onTap({ kind: "word", targetId: run.wordId }, e.currentTarget)}>
      <RunText run={run} furigana={furigana} />
    </button>
  ) : (
    <Hit target={{ kind: "word", targetId: run.wordId }} hit={null} className="word">
      <RunText run={run} furigana={furigana} />
    </Hit>
  );
};

const Switch = ({ label, on, onFlip }: { label: string; on: boolean; onFlip: (on: boolean) => void }) => (
  <button type="button" className={pillClass(on)} aria-pressed={on} onClick={() => onFlip(!on)}>
    {label}
  </button>
);

const Gloss = ({ lookup, glossRef, onClose }: { lookup: WordLookup; glossRef: RefObject<HTMLElement | null>; onClose: () => void }) => (
  <aside ref={glossRef} role="status" aria-label="Lookup" className="reader-lookup">
    <strong lang="ja">{lookup.label}</strong>
    {lookup.reading && <span lang="ja"> {lookup.reading}</span>} <Pill>{lookup.level === null ? "No level" : lookup.level}</Pill>
    <p>{lookup.meanings.join("; ")}</p>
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

const SentenceLine = ({ sentence, furigana }: { sentence: SentenceView; furigana: boolean }) => (
  <li>
    <span lang="ja">
      {piecesOf(sentence.runs).map((piece, i) => (
        <PieceView key={i} piece={piece} furigana={furigana} />
      ))}
    </span>
  </li>
);

export type Finish = {
  read: () => Promise<string | null>;
  back: { to: string; label: string };
};

type Marked = { state: "saving" } | { state: "failed" } | { state: "saved"; next: string | null };

const Ending = ({ finish, reached }: { finish: Finish; reached: boolean }) => {
  const [marked, setMarked] = useState<Marked>({ state: "saving" });
  const save = () => {
    setMarked({ state: "saving" });
    finish.read().then(
      (next) => setMarked({ state: "saved", next }),
      () => setMarked({ state: "failed" }),
    );
  };
  useEffect(() => {
    if (reached) save();
  }, [reached]);
  return (
    <footer className="reader-end">
      <p className="reader-owari" lang="ja">
        おわり
      </p>
      <p>Read. Nothing here is graded</p>
      {marked.state === "failed" && (
        <p role="alert">
          That you read this could not be saved.{" "}
          <Button variant="secondary" onClick={save}>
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

const useScrolled = (ref: RefObject<HTMLElement | null>) => {
  const [read, setRead] = useState({ share: 0, end: false });
  useEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const scrolled = scrolledOf(el);
      setRead({ share: shareOf(scrolled), end: reachedEnd(scrolled) });
    };
    measure();
    el.addEventListener("scroll", measure);
    addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      removeEventListener("resize", measure);
    };
  }, [ref]);
  return read;
};

const useDryLand = (scroller: RefObject<HTMLElement | null>, gloss: RefObject<HTMLElement | null>, tapped: RefObject<HTMLElement | null>, lookup: WordLookup | null) => {
  useEffect(() => {
    if (!lookup) return;
    const delta = scrollToDry({
      wordBottom: tapped.current!.getBoundingClientRect().bottom,
      glossTop: gloss.current!.getBoundingClientRect().top,
    });
    if (delta > 0)
      scroller.current!.scrollBy({
        top: delta,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
  }, [lookup]);
};

const CONFIDENCE: Record<ConfidenceLevel, { label: string; shape: ReactNode }> = {
  high: { label: "確認済み", shape: <circle cx="6" cy="6" r="5" fill="currentColor" /> },
  medium: {
    label: "修正済み",
    shape: (
      <>
        <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6 1.75a4.25 4.25 0 0 0 0 8.5z" fill="currentColor" />
      </>
    ),
  },
  low: { label: "要注意", shape: <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.5" /> },
};

const ConfidenceMark = ({ confidence }: { confidence: ConfidenceLevel }) => {
  const { label, shape } = CONFIDENCE[confidence];
  return (
    <span className="confidence" data-confidence={confidence} role="img" aria-label={label} tabIndex={0}>
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        {shape}
      </svg>
      <span className="confidence-tip" lang="ja" aria-hidden="true">
        {label}
      </span>
    </span>
  );
};

const markedOf = (marks: MarkRequest[]) => new Map(marks.map(({ grammarPointId, occurrence, mark }) => [`${grammarPointId}#${occurrence}`, mark] as const));

const useReaderMarking = (text: TextView, onLookup: (request: LookupRequest) => Promise<LookupView>, onMark: ((mark: MarkRequest) => Promise<void>) | null): Marking => {
  const [marked, setMarked] = useState(() => markedOf(text.marks));
  const seen = useRef(new Map<string, Promise<LookupView>>());
  return {
    lookupOnce: (target) => {
      const key = `${target.kind}#${target.targetId}`;
      const cached = seen.current.get(key);
      if (cached) return cached;
      const fresh = onLookup({ ...target, passageId: text.passageId });
      seen.current.set(key, fresh);
      fresh.catch(() => seen.current.delete(key));
      return fresh;
    },
    verdictOf: (hit) => marked.get(`${hit.id}#${hit.occurrence}`) ?? null,
    mark:
      onMark &&
      (async (hit, verdict) => {
        await onMark({ grammarPointId: hit.id, occurrence: hit.occurrence, mark: verdict });
        setMarked((all) => new Map(all).set(`${hit.id}#${hit.occurrence}`, verdict));
      }),
  };
};

export const TextReader = ({
  text,
  onLookup,
  onMark,
  finish,
}: {
  text: TextView;
  onLookup: (request: LookupRequest) => Promise<LookupView>;
  onMark: ((mark: MarkRequest) => Promise<void>) | null;
  finish: Finish;
}) => {
  const [furigana, setFurigana] = useState(true);
  const [wordList, setWordList] = useState(false);
  const [lookup, setLookup] = useState<WordLookup | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const gloss = useRef<HTMLElement>(null);
  const tapped = useRef<HTMLElement | null>(null);
  const { share, end } = useScrolled(scroller);
  const marking = useReaderMarking(text, onLookup, onMark);
  useDryLand(scroller, gloss, tapped, lookup);
  const tap: Tap = (target, word) => {
    tapped.current = word;
    void onLookup({ ...target, passageId: text.passageId }).then((view) => view.kind === "word" && setLookup(view));
  };
  return (
    <MarkingContext.Provider value={marking}>
      <Screen
        water={readingWater(share)}
        sky={
          <article className="reader" data-words={wordList}>
            <header className="reader-head">
              <div>
                <div className="reader-title">
                  <h1 lang="ja">{text.title}</h1>
                  {text.confidence && <ConfidenceMark confidence={text.confidence} />}
                </div>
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
                      <SentenceLine key={sentence.id} sentence={sentence} furigana={furigana} />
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
    </MarkingContext.Provider>
  );
};
