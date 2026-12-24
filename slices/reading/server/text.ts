import type { ReadingPassage, Token } from "@ibbun/content-graph";
import { showsFurigana, type FuriganaSetting } from "@ibbun/content-graph/levels";
import type { JlptLevel, StudyItemId } from "@ibbun/shared";
import type { CardFace, ConfidenceLevel, GrammarMark, MarkRequest, Run, SentenceView, TextView } from "../contract.ts";

const HAS_KANJI = /[㐀-鿿々]/u;

const hiragana = (katakana: string) => katakana.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export type Reader = {
  furigana: FuriganaSetting;
  textLevel: JlptLevel | null;
  wordLevel: (wordId: StudyItemId) => JlptLevel | null;
  batch: ReadonlySet<StudyItemId>;
  cards: CardFace[];
};

type Sentence = ReadingPassage["sentences"][number];
type Hit = Sentence["grammarPoints"][number];

export type Occurrences = ReadonlyMap<Hit, number>;

export const occurrencesOf = (passage: ReadingPassage): Occurrences => {
  const seen = new Map<StudyItemId, number>();
  return new Map(
    passage.sentences.flatMap((s) => s.grammarPoints).map((hit) => {
      const n = seen.get(hit.grammarPointId) ?? 0;
      seen.set(hit.grammarPointId, n + 1);
      return [hit, n] as const;
    }),
  );
};

export const hasOccurrence = (passage: ReadingPassage, { grammarPointId, occurrence }: Pick<MarkRequest, "grammarPointId" | "occurrence">) =>
  [...occurrencesOf(passage)].some(([hit, n]) => hit.grammarPointId === grammarPointId && n === occurrence);

const wordAt = (sentence: Sentence, token: Token) => sentence.words.find((w) => w.start <= token.start && token.end <= w.end)?.wordId ?? null;

const grammarAt = (reader: Reader, occurrences: Occurrences, sentence: Sentence, token: Token): GrammarMark | null => {
  const hit = sentence.grammarPoints.find((g) => token.start < g.end && g.start < token.end);
  return hit ? { id: hit.grammarPointId, kind: reader.batch.has(hit.grammarPointId) ? "batch" : "earlier", occurrence: occurrences.get(hit) ?? 0 } : null;
};

const runOf = (reader: Reader, occurrences: Occurrences, sentence: Sentence, token: Token): Run => {
  const wordId = wordAt(sentence, token);
  const wordLevel = wordId ? reader.wordLevel(wordId) : null;
  const furigana = HAS_KANJI.test(token.surface) && showsFurigana(reader.furigana, { wordLevel, textLevel: reader.textLevel });
  return { text: token.surface, reading: furigana ? hiragana(token.reading) : null, wordId, grammar: grammarAt(reader, occurrences, sentence, token) };
};

const runsOf = (reader: Reader, occurrences: Occurrences, sentence: Sentence): Run[] =>
  sentence.tokens.length === 0
    ? [{ text: sentence.text, reading: null, wordId: null, grammar: null }]
    : sentence.tokens.map((token) => runOf(reader, occurrences, sentence, token));

const sentenceView = (reader: Reader, occurrences: Occurrences, sentence: Sentence): SentenceView => ({
  id: sentence.id,
  runs: runsOf(reader, occurrences, sentence),
});

const creditsOf = (passage: ReadingPassage) =>
  passage.attribution
    .filter((c) => c.inline)
    .map((c) => ({ text: [c.author, c.dataset ?? c.licenceName].filter(Boolean).join(" · "), ...(c.url ? { href: c.url } : {}) }));

export type BatchTextView = { id: string; confidence: ConfidenceLevel | null; marks: MarkRequest[] };

export const textView = (passage: ReadingPassage, reader: Reader, episode: TextView["episode"], batch: BatchTextView | null = null): TextView => {
  const occurrences = occurrencesOf(passage);
  return {
    batchTextId: batch?.id ?? null,
    confidence: batch?.confidence ?? null,
    marks: batch?.marks ?? [],
    passageId: passage.id,
    title: passage.title,
    episode,
    cards: reader.cards,
    sentences: passage.sentences.map((s) => sentenceView(reader, occurrences, s)),
    credits: creditsOf(passage),
  };
};
