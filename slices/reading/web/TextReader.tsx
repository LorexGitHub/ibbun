import { useState } from "react";
import { Link } from "react-router";
import { Attribution, buttonClass, Furigana, Pill, pillClass } from "@ibbun/ui";
import type { GrammarMark, LookupRequest, LookupView, Run, SentenceView, TextView } from "../contract.ts";
import { levelName } from "./EpisodeList.tsx";
import "./reading.css";

type WordId = NonNullable<Run["wordId"]>;
type WordRun = Run & { wordId: WordId };
type Target = Pick<LookupRequest, "kind" | "targetId">;
type Tap = (target: Target) => void;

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
      <button type="button" className={`grammar grammar-${kind}`} data-grammar={kind} onClick={() => onTap({ kind: "grammar_point", targetId: id })}>
        {piece.runs.map((run, i) => (
          <RunText key={i} run={run} furigana={furigana} />
        ))}
      </button>
    );
  }
  const [run] = piece.runs;
  return isWord(run) ? (
    <button type="button" className="word" onClick={() => onTap({ kind: "word", targetId: run.wordId })}>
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

const LookupCard = ({ lookup }: { lookup: LookupView }) =>
  lookup.kind === "word" ? (
    <aside role="status" aria-label="Lookup" className="reader-lookup">
      <strong lang="ja">{lookup.label}</strong>
      {lookup.reading && <span lang="ja"> {lookup.reading}</span>} <Pill>{lookup.level === null ? "No level" : lookup.level}</Pill>
      <p>{lookup.meanings.join("; ")}</p>
    </aside>
  ) : (
    <aside role="status" aria-label="Lookup" className="reader-lookup">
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

/**
 * A text read as a session (batch-text.md#reading-screen): a Batch Text, Practice Text or Reading Passage.
 * Nothing in it is graded. A tap on a Grammar Point or a Word is a Lookup, and Done for now ends the session.
 * Furigana and the word list are switches in the header; each Sentence's English is its own tap.
 */
export const TextReader = ({
  text,
  onLookup,
  onDone,
}: {
  text: TextView;
  onLookup: (request: LookupRequest) => Promise<LookupView>;
  onDone: () => void;
}) => {
  const [furigana, setFurigana] = useState(true);
  const [wordList, setWordList] = useState(false);
  const [lookup, setLookup] = useState<LookupView | null>(null);
  const tap: Tap = (target) => void onLookup({ ...target, passageId: text.passageId }).then(setLookup);
  return (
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
      <div className="reader-body">
        <div className="reader-text">
          <ol>
            {text.sentences.map((sentence) => (
              <SentenceLine key={sentence.id} sentence={sentence} furigana={furigana} onTap={tap} />
            ))}
          </ol>
          {lookup && <LookupCard lookup={lookup} />}
          <Attribution credits={text.credits} />
          <div className="reader-done">
            <button type="button" className={buttonClass({ variant: "primary", big: true })} onClick={onDone}>
              Done for now
            </button>
          </div>
        </div>
        {wordList && <WordList words={wordsOf(text)} furigana={furigana} onTap={tap} />}
      </div>
    </article>
  );
};
