import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph, StudyItemSummary } from "@ibbun/content-graph";
import { grade, normalise, normaliseMeaning } from "@ibbun/content-graph/grade";
import type { Progress } from "@ibbun/progress";
import { StudyItemId, type LearnerId } from "@ibbun/shared";
import {
  ItemQuery,
  MAX_SUBMISSION_BYTES,
  QuestionQuery,
  Submission,
  type CramItem,
  type FacetName,
  type FacetOutcome,
  type QuestionFacet,
  type Verdict,
} from "../contract.ts";
import { answerDataFor, questionFor } from "./question.ts";

export type CramDeps = { contentGraph: ContentGraph; progress: Progress; sessions: SessionResolver; now: () => Date };

const fail = (c: Context, status: 400 | 404 | 413 | 415, message: string) => c.json({ message }, status);

const queryOf = (c: Context): Record<string, string> | null => {
  const queries = c.req.queries();
  const entries = Object.entries(queries);
  return entries.some(([, values]) => values.length !== 1) ? null : Object.fromEntries(entries.map(([key, [value]]) => [key, value!]));
};

const parseQuery = <S extends z.ZodType>(c: Context, schema: S): { ok: true; data: z.infer<S> } | { ok: false; message: string } => {
  const query = queryOf(c);
  if (!query) return { ok: false, message: "a query key may be given once" };
  const parsed = schema.safeParse(query);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, message: z.prettifyError(parsed.error) };
};

const isJson = (contentType: string | undefined) => /^application\/json\s*(;|$)/i.test(contentType ?? "");

const normaliseFor = (facet: FacetName, input: string) => (facet === "meaning" ? normaliseMeaning(input) : normalise(input));

type Asked = { facet: FacetName; input: string; answerData: QuestionFacet["answerData"] };

const pairFacets = (data: Map<FacetName, QuestionFacet["answerData"]>, facets: Submission["facets"]): Asked[] | null => {
  const asked = facets.flatMap(({ facet, input }) => {
    const answerData = data.get(facet);
    return answerData ? [{ facet, input, answerData }] : [];
  });
  return asked.length === facets.length && new Set(facets.map((f) => f.facet)).size === data.size && asked.length === data.size ? asked : null;
};

const allFail = (asked: Asked[]): FacetOutcome[] => asked.map(({ facet }) => ({ facet, outcome: "fail" }));

const graded = (asked: Asked[]): FacetOutcome[] => asked.map(({ facet, input, answerData }) => ({ facet, ...grade(answerData, input) }));

const review = (parsed: Submission, results: FacetOutcome[], learnerId: LearnerId, at: Date) => ({
  learnerId,
  studyItemId: parsed.studyItemId,
  kind: "cram" as const,
  passed: results.every((r) => r.outcome === "pass"),
  at: at.toISOString(),
  exampleId: parsed.exampleId,
  facets: results.map((r, i) => ({
    facet: r.facet,
    rawInput: parsed.facets[i]!.input,
    normalisedInput: normaliseFor(r.facet, parsed.facets[i]!.input),
    outcome: r.outcome === "pass" ? ("pass" as const) : ("fail" as const),
    ...(r.matchedAnswerId ? { matchedAnswerId: r.matchedAnswerId } : {}),
  })),
  attempts: parsed.attempts,
  hintsOpened: parsed.hintsOpened,
  revealed: parsed.revealed,
  ...(parsed.timeToAnswerMs === undefined ? {} : { timeToAnswerMs: parsed.timeToAnswerMs }),
});

const summariesFor = (contentGraph: ContentGraph, { q, level }: ItemQuery): Promise<StudyItemSummary[]> =>
  q === undefined ? contentGraph.levelList(level!, "grammar_point") : contentGraph.search(q).then((found) => found.filter((i) => i.type === "grammar_point"));

const itemsFor = async ({ contentGraph, progress }: CramDeps, learnerId: LearnerId, query: ItemQuery): Promise<CramItem[]> => {
  const [found, met] = await Promise.all([summariesFor(contentGraph, query), progress.items(learnerId)]);
  const mastery = new Map(met.map((p) => [p.studyItemId, p.mastery]));
  const items = found.map((item) => ({ ...item, mastery: mastery.get(item.id) ?? ("new" as const) }));
  return query.mastery ? items.filter((item) => item.mastery === query.mastery) : items;
};

export const createCramApi = (deps: CramDeps) => {
  const { requireLearner } = createAuthGuards(deps.sessions);
  const { contentGraph, progress, now } = deps;

  return new Hono<AuthEnv>()
    .use(requireLearner())
    .get("/items", async (c) => {
      const query = parseQuery(c, ItemQuery);
      return query.ok ? c.json(await itemsFor(deps, c.get("learner").learnerId, query.data)) : fail(c, 400, query.message);
    })
    .get("/items/:id/question", async (c) => {
      const id = StudyItemId.safeParse(c.req.param("id"));
      if (!id.success) return fail(c, 400, "not a Study Item id");
      const query = parseQuery(c, QuestionQuery);
      if (!query.ok) return fail(c, 400, query.message);
      const page = await contentGraph.studyItem(id.data);
      if (page && query.data.after !== undefined && !page.examples.some((e) => e.id === query.data.after)) return fail(c, 404, "no such Example for that Study Item");
      const question = page && questionFor(page, query.data.after);
      return question ? c.json(question) : fail(c, 404, "nothing to practise");
    })
    .post(
      "/answers",
      bodyLimit({ maxSize: MAX_SUBMISSION_BYTES, onError: (c) => fail(c, 413, "the request body is too large") }),
      async (c) => {
        if (!isJson(c.req.header("content-type"))) return fail(c, 415, "send application/json");
        const body = Submission.safeParse(await c.req.json().catch(() => null));
        if (!body.success) return fail(c, 400, z.prettifyError(body.error));
        const submission = body.data;
        const page = await contentGraph.studyItem(submission.studyItemId);
        const example = page?.item.type === "grammar_point" ? page.examples.find((e) => e.id === submission.exampleId) : undefined;
        if (!example) return fail(c, 404, "no such Example for that Study Item");
        const asked = pairFacets(answerDataFor(example), submission.facets);
        if (!asked) return fail(c, 400, "the facets are not the ones this Example asks");
        const results = submission.revealed ? allFail(asked) : graded(asked);
        if (results.some((r) => r.outcome === "retry")) return c.json({ status: "retry", results } satisfies Verdict);
        const logged = review(submission, results, c.get("learner").learnerId, now());
        await progress.record(logged);
        return c.json({ status: "graded", passed: logged.passed, results } satisfies Verdict);
      },
    );
};
