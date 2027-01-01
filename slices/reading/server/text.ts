import type { ReadingPassage, Token } from "@ibbun/content-graph";
import { showsFurigana, type FuriganaSetting } from "@ibbun/content-graph/levels";
import type { BatchText } from "@ibbun/progress";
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

type Written = { text: string; reading: string; meaning: string | null };
type Span = { text: string; start: number; end: number };
type Chunk = Span & { reading: string; written: Written | null };

const writtenIn = (story: BatchText["story"]): Written[] =>
  story ? [...story.themeWords, ...story.names.map((name) => ({ ...name, meaning: null }))].sort((a, b) => b.text.length - a.text.length) : [];

// why: names and theme words are nouns that match whole tokens, so neither 時 in 時間 nor a verb form counts
const chunksOf = ({ text, tokens }: Sentence, written: readonly Written[]): Chunk[] => {
  const chunks: Chunk[] = [];
  let joinedTo = 0;
  for (const token of tokens) {
    if (token.start < joinedTo) continue;
    const found = written.find((w) => {
      const end = token.start + w.text.length;
      return text.startsWith(w.text, token.start) && tokens.some((t) => t.end === end) && !(token.end === end && token.partOfSpeech[0] === "動詞");
    });
    if (found) joinedTo = token.start + found.text.length;
    chunks.push(
      found
        ? { text: found.text, start: token.start, end: joinedTo, reading: found.reading, written: found }
        : { text: token.surface, start: token.start, end: token.end, reading: hiragana(token.reading), written: null },
    );
  }
  return chunks;
};

const wordAt = (sentence: Sentence, span: Span) => sentence.words.find((w) => w.start <= span.start && span.end <= w.end)?.wordId ?? null;

const grammarAt = (reader: Reader, occurrences: Occurrences, sentence: Sentence, span: Span): GrammarMark | null => {
  const hit = sentence.grammarPoints.find((g) => span.start < g.end && g.start < span.end);
  return hit ? { id: hit.grammarPointId, kind: reader.batch.has(hit.grammarPointId) ? "batch" : "earlier", occurrence: occurrences.get(hit) ?? 0 } : null;
};

const runOf = (reader: Reader, occurrences: Occurrences, sentence: Sentence, chunk: Chunk): Run => {
  const wordId = wordAt(sentence, chunk);
  const wordLevel = wordId ? reader.wordLevel(wordId) : null;
  const { written } = chunk;
  const furigana = HAS_KANJI.test(chunk.text) && (written !== null || showsFurigana(reader.furigana, { wordLevel, textLevel: reader.textLevel }));
  return {
    text: chunk.text,
    reading: furigana ? chunk.reading : null,
    wordId,
    grammar: grammarAt(reader, occurrences, sentence, chunk),
    story: written && { reading: written.reading, meaning: written.meaning },
  };
};

const runsOf = (reader: Reader, occurrences: Occurrences, sentence: Sentence, written: readonly Written[]): Run[] =>
  sentence.tokens.length === 0
    ? [{ text: sentence.text, reading: null, wordId: null, grammar: null, story: null }]
    : chunksOf(sentence, written).map((chunk) => runOf(reader, occurrences, sentence, chunk));

const sentenceView = (reader: Reader, occurrences: Occurrences, sentence: Sentence, written: readonly Written[]): SentenceView => ({
  id: sentence.id,
  runs: runsOf(reader, occurrences, sentence, written),
});

const creditsOf = (passage: ReadingPassage) =>
  passage.attribution
    .filter((c) => c.inline)
    .map((c) => ({ text: [c.author, c.dataset ?? c.licenceName].filter(Boolean).join(" · "), ...(c.url ? { href: c.url } : {}) }));

export type BatchTextView = { id: string; confidence: ConfidenceLevel | null; marks: MarkRequest[]; story: BatchText["story"] };

export const textView = (passage: ReadingPassage, reader: Reader, episode: TextView["episode"], batch: BatchTextView | null = null): TextView => {
  const occurrences = occurrencesOf(passage);
  const written = writtenIn(batch?.story);
  return {
    batchTextId: batch?.id ?? null,
    confidence: batch?.confidence ?? null,
    marks: batch?.marks ?? [],
    passageId: passage.id,
    title: passage.title,
    episode,
    cards: reader.cards,
    sentences: passage.sentences.map((s) => sentenceView(reader, occurrences, s, written)),
    credits: creditsOf(passage),
  };
};
