import type { StudyItemId } from "@ibbun/shared";
import { FIXTURE_PROVENANCE_ID, n5Fixture } from "../fixture/n5.ts";
import type { Graph } from "../graph.ts";
import type { Token } from "../schema.ts";
import { TRIAL_TEXTS, TRIAL_WORDS, type TrialText, type TrialWord } from "./texts.ts";

export type TrialContent = { graph: Graph; passageIds: string[] };

const MARKED = /^([^{]+)(?:\{(.+)\})?$/;
const PIECE = /[^ {]+(?:\{[^}]+\})?/g;

const life = { approval: "approved" as const, retired: false, provenanceId: FIXTURE_PROVENANCE_ID };
const only = { position: 0, ...life };
const allLevelled = { unlevelledWordCount: 0, ...life };

type Piece = { token: Token; point: string | undefined };

const readingOf = (surface: string, word: TrialWord | undefined): string => {
  if (!word) return surface;
  const [lemma, reading, , asWritten = lemma === surface ? reading : surface] = word;
  return asWritten;
};

const piecesOf = (line: string): Piece[] => {
  let end = 0;
  return line.match(PIECE)!.map((piece) => {
    const [, surface, point] = MARKED.exec(piece)!;
    const word = TRIAL_WORDS[surface!];
    const start = end;
    end += surface!.length;
    return { token: { surface: surface!, reading: readingOf(surface!, word), lemma: word ? word[0] : surface!, partOfSpeech: [], conjugationForm: null, start, end }, point };
  });
};

export const trialContent = (): TrialContent => {
  const { graph, ids } = n5Fixture();
  const made: string[] = [];
  const next = () => {
    const id = `00000491-0000-7000-8000-${made.length.toString().padStart(12, "0")}`;
    made.push(id);
    return id;
  };
  const words = new Map<string, string>(Object.entries(ids.words));

  const wordIdOf = (form: string, reading: string, gloss: string): string => {
    const known = words.get(form);
    if (known) return known;
    const id = next();
    words.set(form, id);
    graph.word.push({ id, priorityTags: [], usuallyKana: false, ...life });
    graph.levelCandidate.push({ id: next(), studyItemId: id, level: "N5", kind: "editorial", ...life });
    graph.wordForm.push({ id: next(), wordId: id, text: form, ...only });
    graph.wordReading.push({ id: next(), wordId: id, text: reading, pitchAccent: null, ...only });
    graph.wordSense.push({ id: next(), wordId: id, partsOfSpeech: [], glosses: [gloss], ...only });
    return id;
  };

  const link = (sentenceId: string, { token, point }: Piece) => {
    const span = { spanStart: token.start, spanEnd: token.end };
    const word = TRIAL_WORDS[token.surface];
    if (word) {
      const wordId = wordIdOf(word[0], word[1], word[2]);
      graph.sentenceUsesWord.push({ id: next(), sentenceId, wordId, formId: null, readingId: null, senseId: null, ...span, ...life });
    }
    if (point) graph.sentenceDemonstratesGrammar.push({ id: next(), sentenceId, grammarPointId: ids.grammar[`〜${point}`] as StudyItemId, ...span, ...life });
  };

  const passage = ({ title, lines }: TrialText): string => {
    const id = next();
    graph.readingPassage.push({ id, title, form: "prose", comprehensionQuestions: [], ...life });
    lines.forEach(([japanese, translationEn], position) => {
      const pieces = piecesOf(japanese);
      const sentenceId = next();
      const tokens = pieces.map((p) => p.token);
      graph.sentence.push({ id: sentenceId, text: tokens.map((t) => t.surface).join(""), translationEn, tokens, ...allLevelled });
      graph.passageContainsSentence.push({ id: next(), passageId: id, sentenceId, position, speaker: null, ...life });
      for (const piece of pieces) link(sentenceId, piece);
    });
    return id;
  };

  return { graph, passageIds: TRIAL_TEXTS.map(passage) };
};
