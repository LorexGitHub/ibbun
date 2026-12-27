import { boolean, integer, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { JlptLevel } from "@ibbun/shared";

export const contentGraph = pgSchema("content_graph");

export const APPROVALS = ["draft", "approved", "rejected"] as const;
export type Approval = (typeof APPROVALS)[number];

export const STUDY_ITEM_TYPES = ["grammar_point"] as const;
export type StudyItemType = (typeof STUDY_ITEM_TYPES)[number];

export const LICENCES = [
  "edrdg",
  "cc-by-sa-4.0",
  "cc-by-sa-3.0",
  "cc-by-2.0-fr",
  "cc-by-4.0",
  "cc-by",
  "bsd-3-clause",
  "voicevox",
  "cc0",
  "ibbun",
] as const;
export type Licence = (typeof LICENCES)[number];

export type Source =
  | { kind: "import"; importRunId: string }
  | { kind: "derived"; process: string; version: string }
  | { kind: "generated"; model: string; promptTemplateVersion: string; generationRunId: string }
  | { kind: "authored"; by: string }
  | { kind: "fixture" };

export type Token = {
  surface: string;
  reading: string;
  lemma: string;
  partOfSpeech: string[];
  conjugationForm: string | null;
  start: number;
  end: number;
};

export type ComprehensionQuestion = { question: string; choices: string[]; answer: number };

const lifecycle = () => ({
  approval: text("approval").$type<Approval>().notNull(),
  retired: boolean("retired").notNull(),
  provenanceId: uuid("provenance_id").notNull(),
});

export const importRun = contentGraph.table("import_run", {
  id: uuid("id").primaryKey(),
  dataset: text("dataset").notNull(),
  upstreamVersion: text("upstream_version").notNull(),
  checksum: text("checksum").notNull(),
  status: text("status").notNull(),
  counts: jsonb("counts").$type<Record<string, number>>().notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true }),
});

export const importProgress = contentGraph.table("import_progress", {
  importRunId: uuid("import_run_id").primaryKey(),
  done: integer("done").notNull(),
  notes: jsonb("notes").$type<string[]>().notNull(),
});

export const provenance = contentGraph.table("provenance", {
  id: uuid("id").primaryKey(),
  source: jsonb("source").$type<Source>().notNull(),
  licence: text("licence").$type<Licence>().notNull(),
  author: text("author"),
  sourceUrl: text("source_url"),
  inputs: jsonb("inputs").$type<string[]>().notNull(),
});

export const studyItem = contentGraph.table("study_item", {
  id: uuid("id").primaryKey(),
  type: text("type").$type<StudyItemType>().notNull(),
  ...lifecycle(),
});

export const kanji = contentGraph.table("kanji", {
  id: uuid("id").primaryKey(),
  literal: text("literal").notNull(),
  grade: integer("grade"),
  level: text("level").$type<JlptLevel>(),
});

export const word = contentGraph.table("word", {
  id: uuid("id").primaryKey(),
  priorityTags: jsonb("priority_tags").$type<string[]>().notNull(),
  usuallyKana: boolean("usually_kana").notNull().default(false),
  ...lifecycle(),
});

export const wordForm = contentGraph.table("word_form", {
  id: uuid("id").primaryKey(),
  wordId: uuid("word_id").notNull(),
  position: integer("position").notNull(),
  text: text("text").notNull(),
  ...lifecycle(),
});

export const wordReading = contentGraph.table("word_reading", {
  id: uuid("id").primaryKey(),
  wordId: uuid("word_id").notNull(),
  position: integer("position").notNull(),
  text: text("text").notNull(),
  pitchAccent: jsonb("pitch_accent").$type<number[]>(),
  ...lifecycle(),
});

export const wordSense = contentGraph.table("word_sense", {
  id: uuid("id").primaryKey(),
  wordId: uuid("word_id").notNull(),
  position: integer("position").notNull(),
  partsOfSpeech: jsonb("parts_of_speech").$type<string[]>().notNull(),
  glosses: jsonb("glosses").$type<string[]>().notNull(),
  ...lifecycle(),
});

export type GrammarForm = { text: string; register: "casual" | "polite" };

export const grammarPoint = contentGraph.table("grammar_point", {
  studyItemId: uuid("study_item_id").primaryKey(),
  title: text("title").notNull(),
  forms: jsonb("forms").$type<GrammarForm[]>().notNull(),
  formation: jsonb("formation").$type<string[]>().notNull(),
  register: text("register").$type<"casual" | "neutral" | "polite" | "formal">().notNull(),
  meaning: text("meaning").notNull(),
  notes: text("notes"),
  matcherRule: jsonb("matcher_rule").$type<unknown>(),
});

export const japaneseExplanation = contentGraph.table("japanese_explanation", {
  id: uuid("id").primaryKey(),
  wordSenseId: uuid("word_sense_id"),
  grammarPointId: uuid("grammar_point_id"),
  text: text("text").notNull(),
  ...lifecycle(),
});

export const sentence = contentGraph.table("sentence", {
  id: uuid("id").primaryKey(),
  text: text("text").notNull(),
  translationEn: text("translation_en"),
  tokens: jsonb("tokens").$type<Token[]>().notNull(),
  unlevelledWordCount: integer("unlevelled_word_count").notNull().default(0),
  ...lifecycle(),
});

export const readingPassage = contentGraph.table("reading_passage", {
  id: uuid("id").primaryKey(),
  title: text("title").notNull(),
  form: text("form").$type<"prose" | "dialogue">().notNull(),
  comprehensionQuestions: jsonb("comprehension_questions").$type<ComprehensionQuestion[]>().notNull(),
  ...lifecycle(),
});

export const example = contentGraph.table("example", {
  id: uuid("id").primaryKey(),
  sentenceId: uuid("sentence_id").notNull(),
  studyItemId: uuid("study_item_id").notNull(),
  spanStart: integer("span_start").notNull(),
  spanEnd: integer("span_end").notNull(),
  targetSenseId: uuid("target_sense_id"),
  hint: text("hint"),
  comprehensionQuestion: jsonb("comprehension_question").$type<ComprehensionQuestion>(),
  ...lifecycle(),
});

export const ANSWER_KINDS = ["accepted", "alternate", "known_wrong"] as const;

export const exampleAnswer = contentGraph.table("example_answer", {
  id: uuid("id").primaryKey(),
  exampleId: uuid("example_id").notNull(),
  kind: text("kind").$type<(typeof ANSWER_KINDS)[number]>().notNull(),
  written: text("written").notNull(),
  reading: text("reading"),
  message: text("message"),
  ...lifecycle(),
});

export const sentenceUsesWord = contentGraph.table("sentence_uses_word", {
  id: uuid("id").primaryKey(),
  sentenceId: uuid("sentence_id").notNull(),
  wordId: uuid("word_id").notNull(),
  formId: uuid("form_id"),
  readingId: uuid("reading_id"),
  senseId: uuid("sense_id"),
  spanStart: integer("span_start").notNull(),
  spanEnd: integer("span_end").notNull(),
  ...lifecycle(),
});

export const sentenceDemonstratesGrammar = contentGraph.table("sentence_demonstrates_grammar", {
  id: uuid("id").primaryKey(),
  sentenceId: uuid("sentence_id").notNull(),
  grammarPointId: uuid("grammar_point_id").notNull(),
  spanStart: integer("span_start").notNull(),
  spanEnd: integer("span_end").notNull(),
  ...lifecycle(),
});

export const passageContainsSentence = contentGraph.table("passage_contains_sentence", {
  id: uuid("id").primaryKey(),
  passageId: uuid("passage_id").notNull(),
  sentenceId: uuid("sentence_id").notNull(),
  position: integer("position").notNull(),
  speaker: text("speaker").$type<"男" | "女">(),
  ...lifecycle(),
});

export const grammarRelatesTo = contentGraph.table("grammar_relates_to", {
  id: uuid("id").primaryKey(),
  fromId: uuid("from_id").notNull(),
  toId: uuid("to_id").notNull(),
  kind: text("kind").$type<"see_also" | "contrast">().notNull(),
  comparison: text("comparison"),
  ...lifecycle(),
});

export const wordSupersededBy = contentGraph.table("word_superseded_by", {
  id: uuid("id").primaryKey(),
  retiredWordId: uuid("retired_word_id").notNull(),
  wordId: uuid("word_id").notNull(),
  ...lifecycle(),
});

export const sourceKey = contentGraph.table("source_key", {
  dataset: text("dataset").notNull(),
  upstreamKey: text("upstream_key").notNull(),
  recordId: uuid("record_id").notNull(),
});

export const override = contentGraph.table("override", {
  id: uuid("id").primaryKey(),
  recordId: uuid("record_id").notNull(),
  field: text("field").notNull(),
  value: jsonb("value").$type<unknown>().notNull(),
  basedOn: jsonb("based_on").$type<unknown>(),
  state: text("state").$type<"active" | "stale" | "orphaned">().notNull(),
  ...lifecycle(),
});

export const LEVEL_CANDIDATE_KINDS = ["editorial", "list", "derived"] as const;

export const levelCandidate = contentGraph.table("level_candidate", {
  id: uuid("id").primaryKey(),
  studyItemId: uuid("study_item_id").notNull(),
  level: text("level").$type<JlptLevel>().notNull(),
  kind: text("kind").$type<(typeof LEVEL_CANDIDATE_KINDS)[number]>().notNull(),
  ...lifecycle(),
});

export const recordVersion = contentGraph.table("record_version", {
  recordId: uuid("record_id").primaryKey(),
  version: integer("version").notNull(),
});
