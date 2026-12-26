import type { Authoring, Decider, DecisionOutcome, QueueEntry, QueueReason, Row } from "@ibbun/content-graph/authoring";
import type { Llm } from "@ibbun/llm";
import { z } from "zod";
import { levelOf } from "../../src/checks.ts";
import type { ApprovalConfig } from "../../src/config.ts";
import { exampleDraft, type Rec } from "../../src/drafts.ts";
import { judge, askReviewer, type Judgement } from "../../src/reviewer.ts";
import { fill, rubricFor } from "../../src/rubrics.ts";
import { entryDetail } from "../../src/entry-detail.ts";

export const REFRESH_REASONS = ["stale override", "orphaned override", "example redrafted", "superseded", "unmatched sense"] as const satisfies readonly QueueReason[];
export type RefreshReason = (typeof REFRESH_REASONS)[number];

const isRefreshReason = (reason: QueueReason): reason is RefreshReason => (REFRESH_REASONS as readonly QueueReason[]).includes(reason);

const REFRESH_ROOT = import.meta.dirname;

const rubricOf = (reason: RefreshReason) => rubricFor(reason.replaceAll(" ", "-"), REFRESH_ROOT);

export type RefreshDeps = { authoring: Authoring; llm: Llm; config: ApprovalConfig };

const OverrideDetail = z.strictObject({ overrideId: z.uuid(), field: z.string().min(1).max(100).optional(), suggestedTarget: z.uuid().optional() });

const detailOf = (entry: QueueEntry) => entryDetail(OverrideDetail, entry, `queue entry ${entry.id} has a bad override detail`);
const show = (value: unknown): string => (value === undefined || value === null ? "none" : typeof value === "string" ? value : JSON.stringify(value));

const UPSTREAM_TABLES = ["wordForm", "wordReading", "wordSense"] as const;

const upstreamValue = async (a: Authoring, recordId: string, field: string): Promise<unknown> => {
  for (const table of UPSTREAM_TABLES) {
    const [row] = await a.rows(table, { id: recordId });
    if (row) return (row as Record<string, unknown>)[field];
  }
  return undefined;
};

const overrideFacts = async (a: Authoring, entry: QueueEntry) => {
  const { overrideId, field, suggestedTarget } = detailOf(entry);
  const [override] = await a.rows("override", { id: overrideId });
  if (!override) throw new Error(`queue entry ${entry.id} names no override`);
  const targetId = suggestedTarget ?? override.recordId;
  return {
    override,
    values: {
      record: override.recordId,
      field: show(field ?? override.field),
      basedOn: show(override.basedOn),
      upstream: show(await upstreamValue(a, targetId, override.field)),
      override: show(override.value),
      successor: show(suggestedTarget),
    },
  };
};

const exampleFacts = async (a: Authoring, example: Row<"example">, entry: QueueEntry) => {
  const draft = await exampleDraft(a, example);
  const { sentence } = draft;
  return {
    draft,
    values: {
      level: String(await levelOf(a, example.studyItemId)),
      text: sentence.text,
      translation: show(sentence.translationEn),
      span: sentence.text.slice(example.spanStart, example.spanEnd),
      detail: show(entry.detail),
    },
  };
};

type Subject =
  | { kind: "override"; override: Row<"override"> }
  | { kind: "unit"; records: Rec[]; primary: Rec };

type Prepared = { subject: Subject; versions: Map<string, number>; values: Record<string, string> };

const exampleAtVersions = async (a: Authoring, example: Row<"example">, entry: QueueEntry) => {
  const versions = await a.versions((await exampleDraft(a, example)).records.map((r) => r.id));
  const [current] = await a.rows("example", { id: example.id });
  return { versions, ...(await exampleFacts(a, current!, entry)) };
};

const unmatchedSenseFacts = async (a: Authoring, entry: QueueEntry): Promise<Prepared> => {
  const [example] = await a.rows("example", { id: entry.recordId! });
  if (example) {
    const { draft, values, versions } = await exampleAtVersions(a, example, entry);
    return { subject: { kind: "unit", records: draft.records, primary: draft.primary }, versions, values: { ...values, record: `Example ${example.id}` } };
  }
  const versions = await a.versions([entry.recordId!]);
  const [explanation] = await a.rows("japaneseExplanation", { id: entry.recordId! });
  if (!explanation) throw new Error(`unmatched sense entry ${entry.id} names no Example or Japanese Explanation`);
  const primary: Rec = { table: "japaneseExplanation", id: explanation.id };
  return { subject: { kind: "unit", records: [primary], primary }, versions, values: { record: `Japanese Explanation ${explanation.id}`, text: explanation.text, detail: show(entry.detail) } };
};

const overrideFlagFacts = async (a: Authoring, entry: QueueEntry): Promise<Prepared> => {
  const versions = await a.versions([detailOf(entry).overrideId]);
  const { override, values } = await overrideFacts(a, entry);
  return { subject: { kind: "override", override }, versions, values };
};

const exampleFlagFacts = async (a: Authoring, entry: QueueEntry): Promise<Prepared> => {
  const [example] = await a.rows("example", { id: entry.recordId! });
  if (!example) throw new Error(`${entry.reason} entry ${entry.id} names no Example`);
  const { draft, values, versions } = await exampleAtVersions(a, example, entry);
  return { subject: { kind: "unit", records: draft.records, primary: draft.primary }, versions, values };
};

const PREPARE: Record<RefreshReason, (a: Authoring, entry: QueueEntry) => Promise<Prepared>> = {
  "stale override": overrideFlagFacts,
  "orphaned override": overrideFlagFacts,
  "example redrafted": exampleFlagFacts,
  superseded: exampleFlagFacts,
  "unmatched sense": unmatchedSenseFacts,
};

const retireOverride = (a: Authoring, override: Row<"override">, expectedVersion: number) =>
  a.update("override", { id: override.id }, { retired: true }, expectedVersion);

const settle = (reason: RefreshReason, judgement: Judgement): Judgement => {
  if (judgement.outcome === "approved" && reason === "orphaned override") return { outcome: "escalated", reason: "moving an override to a new target is the supervisor's call" };
  return judgement;
};

const apply = async (a: Authoring, entry: QueueEntry, subject: Subject, versions: Map<string, number>, judgement: Judgement, decider: Decider, verdicts: { criterion: string; pass: boolean; note: string }[]) => {
  const outcome: DecisionOutcome = judgement.outcome;
  const reason = "reason" in judgement ? judgement.reason : undefined;
  if (judgement.outcome === "escalated") {
    if (subject.kind === "unit") {
      await a.decide({ recordTable: subject.primary.table, recordId: subject.primary.id, expectedVersion: versions.get(subject.primary.id)!, outcome, decider, reason, verdicts });
    } else await a.enqueue({ reason: "escalated", recordId: entry.recordId, importRunId: entry.importRunId, detail: { from: entry.reason, reason } });
  } else if (subject.kind === "unit") {
    await a.decideUnit(
      subject.records.map(({ table, id }) => ({ recordTable: table, recordId: id, expectedVersion: versions.get(id)!, outcome, decider, reason, verdicts })),
    );
  } else if (subject.kind === "override") {
    const expectedVersion = versions.get(subject.override.id)!;
    if (judgement.outcome === "approved") await a.update("override", { id: subject.override.id }, { state: "active" }, expectedVersion);
    else await retireOverride(a, subject.override, expectedVersion);
  }
  await a.resolve(entry.id);
};

export const reviewFlag = async (d: RefreshDeps, entry: QueueEntry, reason: RefreshReason) => {
  const rubric = rubricOf(reason);
  const { subject, versions, values } = await PREPARE[reason](d.authoring, entry);
  const asked = await askReviewer(d.llm, `Judge the flag against every criterion. Rubric ${rubric.version}.`, fill(rubric.template, values));
  const verdicts = "answer" in asked ? asked.answer.verdicts.map((v) => ({ criterion: v.criterion, pass: v.pass, note: v.note })) : [];
  const judgement: Judgement = "answer" in asked ? settle(reason, judge(rubric.criteria, asked.answer, d.config.minConfidence)) : { outcome: "escalated", reason: asked.unusable };
  const decider: Decider = { kind: "reviewer", model: asked.model, rubricVersion: rubric.version };
  await apply(d.authoring, entry, subject, versions, judgement, decider, verdicts);
  return judgement;
};

export const reviewRefreshFlags = async (d: RefreshDeps) => {
  const outcomes: Judgement[] = [];
  for (const entry of await d.authoring.queue()) {
    if (isRefreshReason(entry.reason) && entry.recordId) outcomes.push(await reviewFlag(d, entry, entry.reason));
  }
  return outcomes;
};
