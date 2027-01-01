import { useRef, useState } from "react";
import { centreInSheet, ReadingSheet, SessionTitle, SheetPanel, SheetScreen, TextButton, useUpright } from "@ibbun/ui";
import type { CardFace, LookupRequest, LookupView, MarkRequest, SentenceView, TextView } from "../contract.ts";
import { Done } from "./Done.tsx";
import { firstHit, hitKey, isStory, isWord, piecesOf, themeWordsOf, type Piece } from "./pieces.ts";
import { ReaderPanel } from "./ReaderPanel.tsx";
import { RunText } from "./RunText.tsx";
import { StoryWords } from "./StoryWords.tsx";
import { useEscape, useLookup, useMarks, type Marks, type Open } from "./use-reader.ts";
import "./reading.css";

type Tapping = { open: Open | null; onOpen: (open: Open) => void; marks: Marks; furigana: boolean };

const openingOf = (piece: Piece, at: string): Open | null => {
  if (piece.grammar) return { kind: "grammar_point", hit: piece.grammar, at: hitKey(piece.grammar) };
  const [run] = piece.runs;
  if (isStory(run)) return { kind: "story", run, at };
  return isWord(run) ? { kind: "word", id: run.wordId, at } : null;
};

const PieceView = ({ piece, at, open, onOpen, marks, furigana }: Tapping & { piece: Piece; at: string }) => {
  const opening = openingOf(piece, at);
  const text = piece.runs.map((run, i) => <RunText key={i} run={run} furigana={furigana} />);
  if (!opening) return text;
  return (
    <TextButton
      data-at={opening.at}
      data-grammar={piece.grammar?.kind}
      data-mark={piece.grammar ? marks.verdictOf(piece.grammar) : undefined}
      aria-expanded={open?.at === opening.at}
      onPress={() => onOpen(opening)}
    >
      {text}
    </TextButton>
  );
};

const SentenceLine = ({ sentence, ...tapping }: Tapping & { sentence: SentenceView }) => (
  <li>
    {piecesOf(sentence.runs).map((piece, i) => (
      <PieceView key={i} piece={piece} at={`${sentence.id} ${i}`} {...tapping} />
    ))}
  </li>
);

type ReaderProps = {
  text: TextView;
  onLookup: (request: LookupRequest) => Promise<LookupView>;
  onMark: ((mark: MarkRequest) => Promise<void>) | null;
  onRead: () => Promise<unknown>;
  onDone: () => void;
};

export const TextReader = ({ text, onLookup, onMark, onRead, onDone }: ReaderProps) => {
  const furigana = useState(true);
  const upright = useUpright();
  const [open, setOpen] = useState<Open | null>(null);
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

  const sheet = (
    <ReadingSheet label={text.title} upright={upright[0]}>
      <ol className="reader-text" lang="ja">
        {text.sentences.map((sentence) => (
          <SentenceLine key={sentence.id} sentence={sentence} open={open} onOpen={setOpen} marks={marks} furigana={furigana[0]} />
        ))}
      </ol>
    </ReadingSheet>
  );
  const themeWords = themeWordsOf(text);

  return (
    <div ref={screen} className="reader">
      <SessionTitle>
        <h1 lang="ja">{text.title}</h1>
      </SessionTitle>
      <SheetScreen
        sheet={
          themeWords.length === 0 ? (
            sheet
          ) : (
            <div className="reader-story">
              <StoryWords words={themeWords} />
              {sheet}
            </div>
          )
        }
        panel={
          <SheetPanel done={<Done onRead={onRead} onDone={onDone} />}>
            <ReaderPanel
              text={text}
              open={open}
              looked={looked}
              marks={marks}
              cards={text.cards.filter((card) => firstHit(text.sentences, card.id))}
              furigana={furigana}
              upright={upright}
              onCard={goTo}
              onWord={(run) => setOpen({ kind: "word", id: run.wordId, at: "" })}
              onClose={close}
            />
          </SheetPanel>
        }
      />
    </div>
  );
};
