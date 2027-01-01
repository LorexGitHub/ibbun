import type { GrammarMark, Run, SentenceView, TextView } from "../contract.ts";

export type WordId = NonNullable<Run["wordId"]>;
export type WordRun = Run & { wordId: WordId };
export type Piece = { grammar: GrammarMark; runs: Run[] } | { grammar: null; runs: [Run] };

export type StoryRun = Run & { story: NonNullable<Run["story"]> };

export const isStory = (run: Run): run is StoryRun => run.story !== null;

export const isWord = (run: Run): run is WordRun => run.wordId !== null;

export const themeWordsOf = (text: TextView): StoryRun[] => {
  const runs = text.sentences.flatMap((s) => s.runs).filter(isStory).filter((run) => run.story.meaning !== null);
  return runs.filter((run, i) => runs.findIndex((other) => other.text === run.text) === i);
};

export const wordsOf = (text: TextView): WordRun[] => {
  const runs = text.sentences.flatMap((s) => s.runs).filter(isWord);
  return runs.filter((run, i) => runs.findIndex((other) => other.wordId === run.wordId) === i);
};

const sameHit = (a: GrammarMark, b: GrammarMark) => a.id === b.id && a.occurrence === b.occurrence;

export const piecesOf = (runs: Run[]): Piece[] =>
  runs.reduce<Piece[]>((pieces, run) => {
    const last = pieces.at(-1);
    if (run.grammar && last?.grammar && sameHit(last.grammar, run.grammar)) last.runs.push(run);
    else pieces.push(run.grammar ? { grammar: run.grammar, runs: [run] } : { grammar: null, runs: [run] });
    return pieces;
  }, []);

export const hitKey = ({ id, occurrence }: Pick<GrammarMark, "id" | "occurrence">) => `${id}#${occurrence}`;

export const firstHit = (sentences: SentenceView[], id: GrammarMark["id"]): GrammarMark | null | undefined =>
  sentences.flatMap((s) => s.runs).find((run) => run.grammar?.id === id)?.grammar;
