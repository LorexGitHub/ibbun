import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Button, buttonClass, GrabCard } from "@ibbun/ui";
import type { CardFace, GrammarMark, LookupView } from "../contract.ts";
import { RunText } from "./RunText.tsx";
import type { WordRun } from "./pieces.ts";
import type { Looked, Marks, Open, Verdict } from "./use-reader.ts";

const VERDICTS: { verdict: Verdict; glyph: string; label: string }[] = [
  { verdict: "understood", glyph: "✓", label: "Understood" },
  { verdict: "not_understood", glyph: "✗", label: "Not understood" },
];

const Verdicts = ({ hit, marks }: { hit: GrammarMark; marks: Marks }) => {
  const [failed, setFailed] = useState(false);
  const { mark, verdictOf } = marks;
  if (!mark) return null;
  const save = (verdict: Verdict) => {
    setFailed(false);
    mark(hit, verdict).catch(() => setFailed(true));
  };
  return (
    <div className="reader-verdicts" role="group" aria-label="Did you understand it here?">
      <p aria-hidden>Did you understand it here?</p>
      {VERDICTS.map(({ verdict, glyph, label }) => (
        <button key={verdict} type="button" className="reader-button" data-verdict={verdict} aria-pressed={verdictOf(hit) === verdict} onClick={() => save(verdict)}>
          <span aria-hidden>{glyph}</span> {label}
        </button>
      ))}
      {failed && <p role="alert">That could not be saved.</p>}
    </div>
  );
};

type Lookup<K extends LookupView["kind"]> = Extract<LookupView, { kind: K }>;

const About = <K extends LookupView["kind"]>({ looked, kind, children }: { looked: Looked; kind: K; children: (lookup: Lookup<K>) => ReactNode }) => {
  if (looked.state === "loading") return <p>…</p>;
  if (looked.state === "failed") return <p role="alert">This did not load. Tap it again.</p>;
  const isKind = (lookup: LookupView): lookup is Lookup<K> => lookup.kind === kind;
  return isKind(looked.lookup) ? children(looked.lookup) : null;
};

const GrammarCard = ({ hit, face, looked, marks }: { hit: GrammarMark; face: CardFace | undefined; looked: Looked; marks: Marks }) => (
  <>
    <div className="reader-found">
      <div className="reader-face">{face && <GrabCard pattern={face.pattern} />}</div>
      <div>
        <About looked={looked} kind="grammar_point">
          {({ meaning, formation }) => (
            <>
              <strong>{meaning}</strong>
              {formation.length > 0 && <p lang="ja">{formation.join(" / ")}</p>}
            </>
          )}
        </About>
      </div>
    </div>
    <Verdicts key={`${hit.id} ${hit.occurrence}`} hit={hit} marks={marks} />
    <About looked={looked} kind="grammar_point">
      {({ id, met }) => (
        <div className="reader-links">
          <Link className={buttonClass()} to={`/browse/items/${id}`}>
            Open Grammar Point
          </Link>
          {!met && (
            <Link className={buttonClass({ variant: "primary" })} to={`/learn?now=${encodeURIComponent(id)}`}>
              Learn now
            </Link>
          )}
        </div>
      )}
    </About>
  </>
);

const WordCard = ({ looked }: { looked: Looked }) => (
  <About looked={looked} kind="word">
    {({ label, reading, level, meanings }) => (
      <div className="reader-word">
        <strong lang="ja">{label}</strong>
        {reading && <span lang="ja">{reading}</span>}
        <small>{level === null ? "No level" : level}</small>
        <p>{meanings.join("; ")}</p>
      </div>
    )}
  </About>
);

const Closing = ({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) => (
  <section className="reader-card" aria-label={label}>
    <Button aria-label="Close" onClick={onClose}>
      ✕
    </Button>
    {children}
  </section>
);

const Switch = ({ label, on, onFlip }: { label: string; on: boolean; onFlip: (on: boolean) => void }) => (
  <button type="button" className="reader-button" aria-pressed={on} onClick={() => onFlip(!on)}>
    {label}
  </button>
);

const Cards = ({ cards, onCard }: { cards: CardFace[]; onCard: (id: CardFace["id"]) => void }) => (
  <section className="reader-cards" aria-label="Cards in this text">
    {cards.map(({ id, pattern }) => (
      <button key={id} type="button" aria-label={pattern} onClick={() => onCard(id)}>
        <GrabCard pattern={pattern} />
      </button>
    ))}
  </section>
);

const Words = ({ words, furigana, onWord }: { words: WordRun[]; furigana: boolean; onWord: (run: WordRun) => void }) => (
  <section className="reader-words" aria-label="Words">
    {words.length === 0 && <p>This text has no Words to look up.</p>}
    <ul>
      {words.map((run) => (
        <li key={run.wordId}>
          <button type="button" className="reader-button" onClick={() => onWord(run)}>
            <RunText run={run} furigana={furigana} />
          </button>
        </li>
      ))}
    </ul>
  </section>
);

type Flip = readonly [on: boolean, set: (on: boolean) => void];

export type PanelProps = {
  open: Open | null;
  looked: Looked;
  marks: Marks;
  cards: CardFace[];
  words: WordRun[];
  furigana: Flip;
  upright: Flip;
  onCard: (id: CardFace["id"]) => void;
  onWord: (run: WordRun) => void;
  onClose: () => void;
};

const AtRest = ({ cards, words, furigana, upright, onCard, onWord }: PanelProps) => {
  const [listing, setListing] = useState(false);
  return (
    <>
      <div role="group" aria-label="Reader" className="reader-switches">
        <Switch label="Furigana" on={furigana[0]} onFlip={furigana[1]} />
        <Switch label="Upright" on={upright[0]} onFlip={upright[1]} />
        <Switch label="Words" on={listing} onFlip={setListing} />
      </div>
      {listing ? <Words words={words} furigana={furigana[0]} onWord={onWord} /> : <Cards cards={cards} onCard={onCard} />}
      <p className="reader-hint">Tap an underlined part to see its card, or a Word for its meaning.</p>
    </>
  );
};

const Opened = ({ open, cards, looked, marks, onClose }: PanelProps & { open: Open }) =>
  open.kind === "word" ? (
    <Closing label="Word" onClose={onClose}>
      <WordCard looked={looked} />
    </Closing>
  ) : (
    <Closing label="Grammar Point" onClose={onClose}>
      <GrammarCard hit={open.hit} face={cards.find((card) => card.id === open.hit.id)} looked={looked} marks={marks} />
    </Closing>
  );

export const ReaderPanel = (props: PanelProps) => (
  <div className="reader-panel" aria-live="polite">
    {props.open ? <Opened {...props} open={props.open} /> : <AtRest {...props} />}
  </div>
);
