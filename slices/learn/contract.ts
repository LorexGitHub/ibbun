import { z } from "zod";
import { JLPT_LEVELS, JlptLevel, Stories, StudyItemId } from "@ibbun/shared";

export const LEVELS = [...JLPT_LEVELS, "unlevelled"] as const;
export const Level = z.enum(LEVELS);
export type Level = z.infer<typeof Level>;

export const BATCH_MAX = 20;

const unique = (ids: readonly string[]) => new Set(ids).size === ids.length;

export const LevelChange = z.strictObject({ levels: z.array(Level).max(LEVELS.length) });

export const LevelQuery = z.strictObject({ level: JlptLevel.optional() });

export const StartRequest = z.strictObject({ level: JlptLevel.optional() });
export type StartRequest = z.infer<typeof StartRequest>;

export const NextText = z.strictObject({ done: z.number().int().nonnegative(), every: z.literal([3, 5]) });
export type NextText = z.infer<typeof NextText>;

export const State = z.strictObject({
  activeLevels: z.array(Level).max(LEVELS.length),
  batchSize: z.number().int().min(1).max(BATCH_MAX),
  nextText: NextText,
  stories: Stories,
  doneForToday: z.boolean(),
});
export type State = z.infer<typeof State>;

export const LESSON_EXAMPLES = 3;

const Sentence = z.strictObject({ before: z.string(), target: z.string(), after: z.string() });

export const Lesson = z.strictObject({
  studyItemId: StudyItemId,
  title: z.string(),
  pattern: z.string().min(1),
  meaning: z.string(),
  formation: z.array(z.string()),
  casualForms: z.array(z.string()),
  notes: z.string().nullable(),
  japaneseExplanation: z.string().nullable(),
  examples: z.array(Sentence.extend({ translationEn: z.string().nullable() })).min(1).max(LESSON_EXAMPLES),
});
export type Lesson = z.infer<typeof Lesson>;

export const Facet = z.literal("cloze");
export type Facet = z.infer<typeof Facet>;

const Answer = z.strictObject({
  id: z.string(),
  written: z.string(),
  reading: z.string().nullish(),
  message: z.string().nullish(),
});

export const AnswerData = z.strictObject({
  facet: z.literal("japanese"),
  accepted: z.array(Answer),
  alternates: z.array(Answer),
  knownWrong: z.array(Answer),
});
export type AnswerData = z.infer<typeof AnswerData>;

export const GrabCard = z.strictObject({ studyItemId: StudyItemId, pattern: z.string().min(1), meaning: z.string() });
export type GrabCard = z.infer<typeof GrabCard>;

export const QuizPrompt = z.strictObject({
  studyItemId: StudyItemId,
  exampleId: z.string(),
  sentence: Sentence,
  translationEn: z.string().nullable(),
  japaneseExplanation: z.string().nullable(),
  facets: z.array(z.strictObject({ facet: Facet, answerData: AnswerData })).min(1),
  cards: z.array(GrabCard).min(1).max(8),
});
export type QuizPrompt = z.infer<typeof QuizPrompt>;

export const Batch = z.strictObject({
  preferences: z.strictObject({
    convertRomaji: z.boolean(),
    explanations: z.enum(["english", "japanese", "both"]),
  }),
  items: z.array(z.strictObject({ lesson: Lesson, prompt: QuizPrompt })),
});
export type Batch = z.infer<typeof Batch>;
export type BatchItem = Batch["items"][number];

export const QuizAnswer = z
  .strictObject({
    studyItemId: StudyItemId,
    exampleId: z.string().min(1).max(100),
    facets: z.array(z.strictObject({ facet: Facet, input: z.string().max(500), attempts: z.array(z.string().max(500)).max(100) })).min(1).max(5),
    taken: StudyItemId.optional(),
    timeToAnswerMs: z.number().int().nonnegative().max(86_400_000).optional(),
  })
  .refine((a) => a.facets.every((f) => (f.input === "") === (a.taken !== undefined)), { message: "take a card or type an answer, not both", path: ["facets"] });
export type QuizAnswer = z.infer<typeof QuizAnswer>;

export const CompleteRequest = z.strictObject({ answers: z.array(QuizAnswer).min(1).max(BATCH_MAX), now: z.boolean().optional() });
export type CompleteRequest = z.infer<typeof CompleteRequest>;

export const StoryCard = z.strictObject({ studyItemId: StudyItemId, pattern: z.string().min(1), meaning: z.string(), formation: z.array(z.string()) });
export type StoryCard = z.infer<typeof StoryCard>;

export const StoryStart = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("counting") }),
  z.strictObject({ status: z.literal("limit") }),
  z.strictObject({ status: z.literal("writing"), cards: z.array(StoryCard).min(1) }),
]);
export type StoryStart = z.infer<typeof StoryStart>;

export const CompleteResponse = z.strictObject({ recorded: z.number().int(), story: StoryStart });
export type CompleteResponse = z.infer<typeof CompleteResponse>;

export const SkipRequest = z.strictObject({ studyItemId: StudyItemId, now: z.boolean().optional() });
export type SkipRequest = z.infer<typeof SkipRequest>;

export const BATCH_TEXT_LIMIT_24H = 5;
export const BATCH_TEXT_WAIT_MS = 20_000;

export const Run = z.strictObject({
  text: z.string(),
  reading: z.string().nullable(),
  wordId: StudyItemId.nullable(),
  highlight: z.enum(["batch", "earlier"]).nullable(),
  card: StudyItemId.nullable(),
});
export type Run = z.infer<typeof Run>;

export const SentenceView = z.strictObject({ id: z.uuid(), runs: z.array(Run), translation: z.string().nullable() });
export type SentenceView = z.infer<typeof SentenceView>;

export const TextView = z.strictObject({ title: z.string(), sentences: z.array(SentenceView) });
export type TextView = z.infer<typeof TextView>;

export const BatchTextStatus = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("writing") }),
  z.strictObject({ status: z.literal("checking") }),
  z.strictObject({ status: z.literal("ready"), textId: z.uuid(), text: TextView }),
]);
export type BatchTextStatus = z.infer<typeof BatchTextStatus>;

export const ReadRequest = z.strictObject({ textId: z.uuid() });

export const BatchTextQuery = z.strictObject({
  ids: z
    .string()
    .min(1)
    .max(BATCH_MAX * 37)
    .transform((value) => value.split(","))
    .pipe(z.array(StudyItemId).min(1).max(BATCH_MAX).refine(unique, "a Study Item was listed twice")),
});

export const LookupRequest = z.strictObject({ wordId: StudyItemId });
export const LookupView = z.strictObject({ label: z.string(), reading: z.string().nullable(), meanings: z.array(z.string()) });
export type LookupView = z.infer<typeof LookupView>;
