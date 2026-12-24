import type { StudyItemId } from "@ibbun/shared";
import { FIXTURE_PROVENANCE_ID, n5Fixture } from "../fixture/n5.ts";
import type { Graph } from "../graph.ts";
import type { Token } from "../schema.ts";
import { TRIAL_TEXTS, TRIAL_WORDS, type TrialText } from "./texts.ts";

export type TrialContent = { graph: Graph; passageIds: string[] };

const MARKED = /^([^{]+)(?:\{(.+)\})?$/;
const PIECE = /[^ {]+(?:\{[^}]+\})?/g;

const life = { approval: "approved" as const, retired: false, provenanceId: FIXTURE_PROVENANCE_ID };

type Piece = { token: Token; point: string | undefined };

const piecesOf = (line: string): Piece[] => {
  let end = 0;
  return line.match(PIECE)!.map((piece) => {
    const [, surface, point] = MARKED.exec(piece)!;
    const [lemma, reading, , surfaceReading] = TRIAL_WORDS[surface!] ?? [surface!, surface!];
    const start = end;
    end += surface!.length;
    const spoken = surfaceReading ?? (lemma === surface ? reading : surface!);
    return { token: { surface: surface!, reading: spoken, lemma, partOfSpeech: [], conjugationForm: null, start, end }, point };
  });
};

export const trialContent = (): TrialContent => {
  const { graph, ids } = n5Fixture();
  let n = 0;
  const next = () => `00000491-0000-7000-8000-${(++n).toString().padStart(12, "0")}`;
  const words = new Map<string, string>(Object.entries(ids.words));

  const wordIdOf = (form: string, reading: string, gloss: string): string => {
    const known = words.get(form);
    if (known) return known;
    const id = next();
    words.set(form, id);
    graph.word.push({ id, priorityTags: [], usuallyKana: false, ...life });
    graph.levelCandidate.push({ id: next(), studyItemId: id, level: "N5", kind: "editorial", ...life });
    graph.wordForm.push({ id: next(), wordId: id, position: 0, text: form, ...life });
    graph.wordReading.push({ id: next(), wordId: id, position: 0, text: reading, pitchAccent: null, ...life });
    graph.wordSense.push({ id: next(), wordId: id, position: 0, partsOfSpeech: [], glosses: [gloss], ...life });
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
      graph.sentence.push({ id: sentenceId, text: tokens.map((t) => t.surface).join(""), translationEn, tokens, unlevelledWordCount: 0, ...life });
      graph.passageContainsSentence.push({ id: next(), passageId: id, sentenceId, position, speaker: null, ...life });
      for (const piece of pieces) link(sentenceId, piece);
    });
    return id;
  };

  return { graph, passageIds: TRIAL_TEXTS.map(passage) };
};
