import { randomUUID } from "node:crypto";
import { z } from "zod";
import { matchRule, type Authoring, type MatcherRule, type Row } from "@ibbun/content-graph/authoring";
import { ContentGenerate } from "@ibbun/content-graph/jobs";
import { defineJob, handler, type JobHandler, type Jobs } from "@ibbun/jobs";
import { derivedProvenance } from "../derived-provenance.ts";

export type MatcherRunsDeps = { authoring: Authoring; jobs: Pick<Jobs, "enqueue"> };
export type MatcherRunsReport = { proposed: number; requested: number };

export const EXAMPLES_PER_GRAMMAR_POINT = 5;

const LINKS_PER_INSERT = 1000;

const PROCESS = { name: "matcher-run", version: "1" } as const;

export const MatcherRuns = defineJob("import.matcher-runs", z.strictObject({}));

const live = { approval: "approved", retired: false } as const;
const spanKey = (sentenceId: string, grammarPointId: string, start: number, end: number) => `${sentenceId}\0${grammarPointId}\0${start}\0${end}`;

const rulesToRun = async (authoring: Authoring) => {
  const approved = new Set((await authoring.rows("studyItem", { type: "grammar_point", ...live })).map((i) => i.id));
  return (await authoring.rows("grammarPoint")).flatMap((p) => (approved.has(p.studyItemId) && p.matcherRule ? [{ id: p.studyItemId, rule: p.matcherRule as MatcherRule }] : []));
};

const proposeLinks = async (authoring: Authoring): Promise<number> => {
  const [rules, sentences, existing] = await Promise.all([rulesToRun(authoring), authoring.rows("sentence", live), authoring.rows("sentenceDemonstratesGrammar")]);
  const known = new Set(existing.map((l) => spanKey(l.sentenceId, l.grammarPointId, l.spanStart, l.spanEnd)));
  const provenanceId = await derivedProvenance(authoring, PROCESS);
  const drafts: Row<"sentenceDemonstratesGrammar">[] = rules.flatMap(({ id: grammarPointId, rule }) =>
    sentences.flatMap((s) =>
      matchRule(rule, s.tokens)
        .filter(({ start, end }) => !known.has(spanKey(s.id, grammarPointId, start, end)))
        .map(({ start, end }) => ({ id: randomUUID(), sentenceId: s.id, grammarPointId, spanStart: start, spanEnd: end, approval: "draft" as const, retired: false, provenanceId })),
    ),
  );
  const proposed = drafts.length;
  while (drafts.length) await authoring.insert("sentenceDemonstratesGrammar", drafts.splice(0, LINKS_PER_INSERT));
  return proposed;
};

const requestTopUps = async ({ authoring, jobs }: MatcherRunsDeps): Promise<number> => {
  const approved = await authoring.rows("example", live);
  const have = (id: string) => approved.filter((e) => e.studyItemId === id).length;
  const open = new Set((await authoring.rows("generationRequest", { kind: "examples" })).filter((r) => r.status === "open" || r.status === "in review").map((r) => r.targetId));
  const short = (await rulesToRun(authoring)).filter(({ id }) => have(id) < EXAMPLES_PER_GRAMMAR_POINT && !open.has(id));
  for (const { id } of short) {
    const request = await authoring.requestGeneration({ targetId: id, kind: "examples", reason: "matcher run" });
    await jobs.enqueue(ContentGenerate, { requestId: request.id });
  }
  return short.length;
};

export const runMatchers = async (deps: MatcherRunsDeps): Promise<MatcherRunsReport> => {
  const proposed = await proposeLinks(deps.authoring);
  return { proposed, requested: await requestTopUps(deps) };
};

export const matcherRunsJob = (exclusively: (work: (deps: MatcherRunsDeps) => Promise<void>) => Promise<void>): JobHandler =>
  handler(MatcherRuns, () => exclusively(async (deps) => void (await runMatchers(deps))));
