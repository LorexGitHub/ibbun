import type { CSSProperties } from "react";
import { Furigana, TextButton } from "@ibbun/ui";
import type { Run, SentenceView, TextView } from "../contract.ts";
import type { Waited } from "./use-batch-text.ts";
import { rich, t } from "./words.ts";

// why: a word joiner, so the mark never starts a column away from its Sentence
const JOINED = "⁠";

type CardId = NonNullable<Run["card"]>;
type WordId = NonNullable<Run["wordId"]>;
export type Tap = { kind: "word"; wordId: WordId } | { kind: "card"; id: CardId } | { kind: "translation"; translation: string };

type Piece = { card: Run["card"]; runs: Run[] };

const piecesOf = (runs: Run[]): Piece[] =>
  runs.reduce<Piece[]>((pieces, run) => {
    const last = pieces.at(-1);
    if (run.card && last?.card === run.card) last.runs.push(run);
    else pieces.push({ card: run.card, runs: [run] });
    return pieces;
  }, []);

const tapOf = ({ card, runs: [run] }: Piece): Tap | null => {
  if (card) return { kind: "card", id: card };
  return run?.wordId ? { kind: "word", wordId: run.wordId } : null;
};

const highlightOf = ({ card, runs: [run] }: Piece) => (card ? "card" : (run?.highlight ?? "none"));

const PieceView = ({ piece, furigana, onTap }: { piece: Piece; furigana: boolean; onTap: (tap: Tap) => void }) => {
  const text = <Furigana segments={piece.runs.map((run) => ({ text: run.text, ...(run.reading && { reading: run.reading }) }))} readings={furigana} />;
  const tap = tapOf(piece);
  if (!tap) return text;
  return (
    <TextButton data-highlight={highlightOf(piece)} onPress={() => onTap(tap)}>
      {text}
    </TextButton>
  );
};

const Line = ({ sentence: { runs, translation }, place, furigana, onTap }: { sentence: SentenceView; place: number; furigana: boolean; onTap: (tap: Tap) => void }) => (
  <li style={{ "--line": place } as CSSProperties}>
    {piecesOf(runs).map((piece, i) => (
      <PieceView key={i} piece={piece} furigana={furigana} onTap={onTap} />
    ))}
    {translation !== null && (
      <TextButton className="story-translate" aria-label={t("Show translation")} onPress={() => onTap({ kind: "translation", translation })}>
        {JOINED}訳
      </TextButton>
    )}
  </li>
);

export const StoryLines = ({ text, furigana, onTap }: { text: TextView; furigana: boolean; onTap: (tap: Tap) => void }) => (
  <ol className="story-text" lang="ja">
    {text.sentences.map((sentence, place) => (
      <Line key={sentence.id} sentence={sentence} place={place} furigana={furigana} onTap={onTap} />
    ))}
  </ol>
);

const STEPS = [
  { status: "writing", label: "Writing it with your new cards" },
  { status: "checking", label: "Checking it" },
] as const;

export const StorySteps = ({ status }: { status: Waited["status"] }) => {
  if (status === "late") {
    return (
      <p role="status" className="story-steps">
        {rich("It is taking longer than usual. It waits for you on Today and in {reading}.", { reading: <a href="/reading">{t("Reading")}</a> })}
      </p>
    );
  }
  return (
    <ol className="story-steps" aria-live="polite">
      {STEPS.map((step) => (
        <li key={step.status} aria-current={step.status === status ? "step" : undefined}>
          {t(step.label)}
        </li>
      ))}
    </ol>
  );
};
