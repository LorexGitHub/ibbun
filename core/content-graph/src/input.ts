import { getTableColumns } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { JlptLevel } from "@ibbun/shared";
import { z } from "zod";
import { DECISION_OUTCOMES, GENERATION_STATUSES, QUEUE_REASONS } from "./authoring/schema.ts";
import { tables } from "./graph.ts";
import { APPROVALS } from "./schema.ts";

export const MAX_TEXT = 100_000;
export const MAX_ROWS = 10_000;
export const MAX_JSON = 1_000_000;

export const parseInput = <S extends z.ZodType>(schema: S, value: unknown, what: string): z.infer<S> => {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new TypeError(`invalid ${what}: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
};

export const Uuid = z.uuid();
export const Version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
export const UuidList = z.array(Uuid).max(MAX_ROWS);
export const text = (max = MAX_TEXT) => z.string().max(max).refine((v) => v.trim() !== "", "must not be blank");
export const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const json = z.json().refine((v) => JSON.stringify(v).length <= MAX_JSON, "too large");

// why: Sudachi answers a space inside a Sentence as a token of its own, so these may be whitespace
const tokenText = z.string().min(1).max(200);

export const Token = z.strictObject({
  surface: tokenText,
  reading: tokenText,
  lemma: tokenText,
  partOfSpeech: z.array(text(100)).max(8),
  conjugationForm: text(100).nullable(),
  start: count,
  end: count,
});

const TEXT_ENUMS: Record<string, readonly [string, ...string[]]> = {
  "approvalDecision.outcome": DECISION_OUTCOMES,
  "queueEntry.reason": QUEUE_REASONS,
  "generationRequest.status": GENERATION_STATUSES,
};

const SCALARS: Record<string, z.ZodType> = {
  PgUUID: Uuid,
  PgInteger: z.number().int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER),
  string: z.string().max(MAX_TEXT),
  number: z.number().finite(),
  boolean: z.boolean(),
  date: z.date().refine((d) => !Number.isNaN(d.getTime()), "invalid date"),
  json,
};

const enumValuesOf = (column: PgColumn, table: string) => column.enumValues || (column.name === "approval" ? APPROVALS : TEXT_ENUMS[`${table}.${column.name}`]);

const valueSchema = (column: PgColumn, table: string): z.ZodType => {
  const enumValues = enumValuesOf(column, table);
  if (enumValues) return z.enum(enumValues as [string, ...string[]]);
  if (column.dataType === "array") return z.array(columnSchema((column as unknown as { baseColumn: PgColumn }).baseColumn)).max(MAX_ROWS);
  const kind = Object.hasOwn(SCALARS, column.columnType) ? column.columnType : column.dataType;
  if (!Object.hasOwn(SCALARS, kind)) throw new Error(`no input schema for ${column.columnType}`);
  return SCALARS[kind]!;
};

const columnSchema = (column: PgColumn, table = ""): z.ZodType => {
  const schema = valueSchema(column, table);
  return column.notNull ? schema : schema.nullable();
};

const shapes = Object.fromEntries(
  Object.entries(tables).map(([name, table]) => [name, Object.fromEntries(Object.entries(getTableColumns(table)).map(([key, column]) => [key, columnSchema(column as PgColumn, name)]))]),
) as Record<string, Record<string, z.ZodType>>;

export const TableName = z.enum(Object.keys(tables) as [keyof typeof tables, ...(keyof typeof tables)[]]);

const shape = (name: string) => shapes[name]!;

export const rowSchema = (name: string) => z.strictObject(shape(name));
export const whereSchema = (name: string) =>
  z
    .strictObject(shape(name))
    .partial()
    .superRefine((where, ctx) => {
      for (const [key, value] of Object.entries(where)) if (value === undefined) ctx.addIssue({ code: "custom", path: [key], message: "must not be undefined" });
    });
export const patchSchema = (name: string) => whereSchema(name).refine((patch) => Object.keys(patch).length > 0, "must change at least one column");

export const RECORD_TABLES = Object.entries(tables)
  .filter(([, table]) => ["id", "approval", "retired"].every((key) => key in getTableColumns(table)))
  .map(([name]) => name) as [string, ...string[]];

export const VERSIONED_TABLES: ReadonlySet<string> = new Set([...RECORD_TABLES, "grammarPoint", "provenance"]);

const Decider = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("reviewer"), model: text(200), rubricVersion: text(200) }),
  z.strictObject({ kind: z.literal("supervisor") }),
  z.strictObject({ kind: z.literal("derived"), process: text(200), version: text(200) }),
]);

export const Decision = z.strictObject({
  recordTable: z.enum(RECORD_TABLES),
  recordId: Uuid,
  expectedVersion: Version,
  outcome: z.enum(DECISION_OUTCOMES),
  decider: Decider,
  verdicts: z.array(z.strictObject({ criterion: text(500), pass: z.boolean(), note: text(2000).optional() })).max(100).optional(),
  reason: text(2000).nullable().optional(),
});

export const DecisionUnit = z.array(Decision).min(1).max(MAX_ROWS);

export const GenerationRequestInput = z.strictObject({ targetId: Uuid, kind: text(100), reason: text(500) });

export const GenerationRunInput = z.strictObject({
  requestId: Uuid,
  model: text(200),
  promptTemplateVersion: text(200),
  inputs: z.array(json).max(1000),
  tokens: count,
  inputTokens: count.optional(),
  outputTokens: count.optional(),
  cost: z.number().finite().min(0),
});

export const GenerationRunsSince = z.tuple([text(100), z.date().refine((d) => !Number.isNaN(d.getTime()), "must be a valid time")]);

const optionalRef = Uuid.nullable().optional();
export const QueueFilter = z.strictObject({ reason: z.enum(QUEUE_REASONS).optional(), importRunId: Uuid.optional(), generationRunId: Uuid.optional() });
export const NewQueueEntry = z.strictObject({
  reason: z.enum(QUEUE_REASONS),
  recordId: optionalRef,
  importRunId: optionalRef,
  generationRunId: optionalRef,
  generationRequestId: optionalRef,
  detail: json.nullable().optional(),
});

export const GenerationStatusInput = z.enum(["in review", "done"]);
export const DerivedLinkIds = z.array(Uuid).min(1).max(MAX_ROWS).refine((ids) => new Set(ids).size === ids.length, "must not repeat an id");

const MatcherToken = z
  .strictObject({ lemma: text(200).optional(), endsWith: text(100).optional(), partOfSpeech: z.array(text(100)).min(1).max(8).optional(), conjugationForm: text(100).optional() })
  .refine((t) => Object.keys(t).length > 0, "must constrain something");
const MatcherGap = z.strictObject({ gap: z.number().int().min(1).max(20) });
const MatcherPattern = z.tuple([MatcherToken], z.union([MatcherToken, MatcherGap])).refine((p) => p.length <= 50, "too long");
export const MatcherRule = z.strictObject({ pattern: MatcherPattern, or: z.array(MatcherPattern).min(1).max(10).optional() });

export const AnswerFlag = z.strictObject({ exampleId: Uuid, reviewId: Uuid, facet: text(50), input: z.string().max(1000) });

const key = text(512);
const strings = (max: number, each = 2000) => z.array(text(each)).max(max);
const levelKey = z.strictObject({ key, level: JlptLevel });
export const RECORDS = {
  jmdict: z.strictObject({
    key,
    forms: strings(200, 200),
    readings: z.array(z.strictObject({ text: text(200), pitchAccent: z.array(count).max(20).nullable() })).max(200),
    senses: z.array(z.strictObject({ partsOfSpeech: strings(30, 100), glosses: strings(200) })).max(200),
    priorityTags: strings(50, 50),
    usuallyKana: z.boolean(),
  }),
  kanjidic: z.strictObject({ key: text(8), grade: count.max(10).nullable() }),
  tatoeba: z.strictObject({
    key,
    text: text(2000),
    translationEn: text(2000),
    tokens: z.array(Token).max(500),
    links: z.array(z.strictObject({ entry: text(50).nullable(), form: text(200), reading: text(200).nullable(), sense: count.min(1).nullable(), start: count, end: count })).max(200).optional(),
    author: text(200).nullable(),
    licence: z.enum(["cc-by-2.0-fr", "cc0"]),
  }),
  tanos: levelKey,
  yomitan: levelKey,
  "wiktionary-ja": z.strictObject({ key, title: text(200), text: text(20_000) }),
  unidic: z.strictObject({ key, form: text(200), reading: text(200), pitchAccent: z.array(count).min(1).max(20) }),
};

export const Dataset = z.enum(Object.keys(RECORDS) as [keyof typeof RECORDS, ...(keyof typeof RECORDS)[]]);
export const MAX_RECORDS = 2_000_000;

export const Run = z.strictObject({ upstreamVersion: text(200), checksum: text(200) });

export const SnapshotOptions = z.strictObject({
  breaker: z.strictObject({ maxChangedShare: z.number().min(0).max(1), maxExamplesRedrafted: count, maxLevelChanges: count }).optional(),
  release: z.boolean().optional(),
  senseThreshold: z.number().min(0).max(1).optional(),
  stepRows: z.number().int().min(1).max(1000).optional(),
});

export const KanjiText = text(10_000);

export const Level = JlptLevel;
export const BrowsableType = z.enum(["grammar_point"]);
export const SearchOptions = z.strictObject({ limit: z.number().int().min(1).max(200).optional(), type: BrowsableType.optional() });
export const SearchQuery = text(200);
export const IdList = z.array(Uuid).max(200_000);
export const Changed = z.strictObject({ studyItemIds: z.array(Uuid).max(MAX_ROWS).optional(), sentenceIds: z.array(Uuid).max(MAX_ROWS).optional() });

export const columnsSchema = (name: string) =>
  z.array(z.enum(Object.keys(shape(name)) as [string, ...string[]])).min(1).max(Object.keys(shape(name)).length);
