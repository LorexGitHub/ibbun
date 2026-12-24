import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { centreInSheet, ReadingSheet, SheetScreen, useUpright } from "@ibbun/ui";
import type { CardFace, ConfidenceLevel, LookupRequest, LookupView, MarkRequest, SentenceView, TextView } from "../contract.ts";
import { Ending, type Finish } from "./Ending.tsx";
import { levelName } from "./EpisodeList.tsx";
import { firstHit, hitKey, isWord, piecesOf, wordsOf, type Piece } from "./pieces.ts";
import { ReaderPanel } from "./ReaderPanel.tsx";
import { RunText } from "./RunText.tsx";
import { useEscape, useLookup, useMarks, type Marks, type Open } from "./use-reader.ts";
import "./reading.css";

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
    <span className="confidence" data-confidence={confidence}>
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        {shape}
      </svg>
      <span lang="ja">{label}</span>
    </span>
  );
};

type Tapping = { open: Open | null; onOpen: (open: Open) => void; marks: Marks; furigana: boolean };

const pressing = (act: () => void) => ({
  onClick: act,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    act();
  },
});

const openingOf = (piece: Piece, at: string): Open | null => {
  if (piece.grammar) return { kind: "grammar_point", hit: piece.grammar, at: hitKey(piece.grammar) };
  const [run] = piece.runs;
  return isWord(run) ? { kind: "word", id: run.wordId, at } : null;
};

const PieceView = ({ piece, at, open, onOpen, marks, furigana }: Tapping & { piece: Piece; at: string }) => {
  const opening = openingOf(piece, at);
  const text = piece.runs.map((run, i) => <RunText key={i} run={run} furigana={furigana} />);
  if (!opening) return text;
  return (
    <span
      role="button"
      tabIndex={0}
      data-at={opening.at}
      data-grammar={piece.grammar?.kind}
      data-mark={piece.grammar ? marks.verdictOf(piece.grammar) : undefined}
      aria-expanded={open?.at === opening.at}
      {...pressing(() => onOpen(opening))}
    >
      {text}
    </span>
  );
};

const SentenceLine = ({ sentence, ...tapping }: Tapping & { sentence: SentenceView }) => (
  <li>
    {piecesOf(sentence.runs).map((piece, i) => (
      <PieceView key={i} piece={piece} at={`${sentence.id} ${i}`} {...tapping} />
    ))}
  </li>
);

const Title = ({ text }: { text: TextView }) => (
  <header className="reader-head">
    <h1 lang="ja">{text.title}</h1>
    <div>
      {text.confidence && <ConfidenceMark confidence={text.confidence} />}
      {text.episode && (
        <p>
          Episode {text.episode.number}, {levelName(text.episode.level)}
        </p>
      )}
    </div>
  </header>
);

type ReaderProps = {
  text: TextView;
  onLookup: (request: LookupRequest) => Promise<LookupView>;
  onMark: ((mark: MarkRequest) => Promise<void>) | null;
  finish: Finish;
};

export const TextReader = ({ text, onLookup, onMark, finish }: ReaderProps) => {
  const furigana = useState(true);
  const upright = useUpright();
  const [open, setOpen] = useState<Open | null>(null);
  const [ended, setEnded] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const looked = useLookup(open, text.passageId, onLookup);
  const marks = useMarks(text.marks, onMark);

  const goTo = (id: CardFace["id"]) => {
    const hit = firstHit(text.sentences, id)!;
    const place = screen.current!.querySelector<HTMLElement>(`[data-at="${hitKey(hit)}"]`)!;
    setOpen({ kind: "grammar_point", hit, at: hitKey(hit) });
    place.focus({ preventScroll: true });
    centreInSheet(place);
  };

  const close = () => {
    screen.current!.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
    setOpen(null);
  };

  useEscape(open !== null, close);

  return (
    <div ref={screen} className="reader">
      <SheetScreen
        sheet={
          <ReadingSheet label={text.title} upright={upright[0]} onEnd={() => setEnded(true)}>
            <Title text={text} />
            <ol className="reader-text" lang="ja">
              {text.sentences.map((sentence) => (
                <SentenceLine key={sentence.id} sentence={sentence} open={open} onOpen={setOpen} marks={marks} furigana={furigana[0]} />
              ))}
            </ol>
            <Ending finish={finish} reached={ended} credits={text.credits} />
          </ReadingSheet>
        }
        panel={
          <ReaderPanel
            open={open}
            looked={looked}
            marks={marks}
            cards={text.cards.filter((card) => firstHit(text.sentences, card.id))}
            words={wordsOf(text)}
            furigana={furigana}
            upright={upright}
            onCard={goTo}
            onWord={(run) => setOpen({ kind: "word", id: run.wordId, at: "" })}
            onClose={close}
          />
        }
      />
    </div>
  );
};
