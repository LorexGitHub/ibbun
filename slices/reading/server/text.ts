import type { ReadingPassage, Token } from "@ibbun/content-graph";
import { showsFurigana, type FuriganaSetting } from "@ibbun/content-graph/levels";
import type { JlptLevel, StudyItemId } from "@ibbun/shared";
import type { GrammarMark, Run, SentenceView, TextView } from "../contract.ts";

const HAS_KANJI = /[㐀-鿿々]/u;

const hiragana = (katakana: string) => katakana.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export type Reader = {
  furigana: FuriganaSetting;
  textLevel: JlptLevel | null;
  wordLevel: (wordId: StudyItemId) => JlptLevel | null;
  batch: ReadonlySet<StudyItemId>;
};

type Sentence = ReadingPassage["sentences"][number];

const wordAt = (sentence: Sentence, token: Token) => sentence.words.find((w) => w.start <= token.start && token.end <= w.end)?.wordId ?? null;

const grammarAt = (reader: Reader, sentence: Sentence, token: Token): GrammarMark | null => {
  const hit = sentence.grammarPoints.find((g) => token.start < g.end && g.start < token.end);
  return hit ? { id: hit.grammarPointId, kind: reader.batch.has(hit.grammarPointId) ? "batch" : "earlier" } : null;
};

const runOf = (reader: Reader, sentence: Sentence, token: Token): Run => {
  const wordId = wordAt(sentence, token);
  const wordLevel = wordId ? reader.wordLevel(wordId) : null;
  const furigana = HAS_KANJI.test(token.surface) && showsFurigana(reader.furigana, { wordLevel, textLevel: reader.textLevel });
  return { text: token.surface, reading: furigana ? hiragana(token.reading) : null, wordId, grammar: grammarAt(reader, sentence, token) };
};

const runsOf = (reader: Reader, sentence: Sentence): Run[] =>
  sentence.tokens.length === 0
    ? [{ text: sentence.text, reading: null, wordId: null, grammar: null }]
    : sentence.tokens.map((token) => runOf(reader, sentence, token));

const sentenceView = (reader: Reader, sentence: Sentence): SentenceView => ({
  id: sentence.id,
  runs: runsOf(reader, sentence),
  translation: sentence.translationEn,
});

const creditsOf = (passage: ReadingPassage) =>
  passage.attribution
    .filter((c) => c.inline)
    .map((c) => ({ text: [c.author, c.dataset ?? c.licenceName].filter(Boolean).join(" · "), ...(c.url ? { href: c.url } : {}) }));

export const textView = (passage: ReadingPassage, reader: Reader, episode: TextView["episode"]): TextView => ({
  passageId: passage.id,
  title: passage.title,
  episode,
  sentences: passage.sentences.map((s) => sentenceView(reader, s)),
  credits: creditsOf(passage),
});
