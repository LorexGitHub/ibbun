import { Hono } from "hono";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import { StaleVersionError, type Authoring, type Row } from "@ibbun/content-graph/authoring";
import type { Rec } from "../src/drafts.ts";
import { GenerationRunId, parseJsonBody, parseParam, parseQuery, requireNoBody, SampleId, Text } from "../src/http.ts";
import { ExpectedVersionWire } from "../src/wire.ts";
import type { Sampling } from "./sampler.ts";
import { SAMPLE_KINDS, type Sample } from "./types.ts";

const Verdict = z.strictObject({
  verdict: z.enum(["confirm", "reject"]),
  note: Text(2000).optional(),
  expectedVersions: z.array(ExpectedVersionWire).min(1).max(200).refine((items) => new Set(items.map((x) => x.id)).size === items.length, "must not repeat a record id"),
});
const ReReview = z
  .strictObject({ generationRunId: GenerationRunId, rubricVersion: Text(100), model: Text(100) })
  .partial()
  .refine((f) => Object.keys(f).length > 0, "name a Generation Run, a rubric version or a model");
const SamplesQuery = z.strictObject({ status: z.enum(["pending", "confirmed", "rejected"]).optional() });
const Kind = z.enum(SAMPLE_KINDS);

type Preview = { text: string; translation?: string };

const ofSentence = (s: Row<"sentence">): Preview => ({ text: s.text, translation: s.translationEn ?? undefined });

const preview = async (authoring: Authoring, { table, id }: Rec): Promise<Preview> => {
  if (table === "japaneseExplanation") return { text: (await authoring.rows("japaneseExplanation", { id }))[0]?.text ?? "" };
  const [example] = table === "example" ? await authoring.rows("example", { id }) : [];
  const [sentence] = await authoring.rows("sentence", { id: example?.sentenceId ?? id });
  return sentence ? ofSentence(sentence) : { text: `${table} ${id}` };
};

const present = async (authoring: Authoring, s: Sample) => {
  const versionMap = await authoring.versions(s.unit.map((rec) => rec.id));
  const versions = s.unit.map(({ id }) => ({ id, version: versionMap.get(id)! }));
  return {
    id: s.id,
    kind: s.kind,
    reason: s.reason,
    status: s.status,
    record: s.primary,
    versions,
    model: s.model,
    rubricVersion: s.rubricVersion,
    note: s.note,
    at: s.at.toISOString(),
    ...(await preview(authoring, s.primary)),
  };
};

export const createSamplingApi = ({ authoring, sampling, sessions }: { authoring: Authoring; sampling: Sampling; sessions: SessionResolver }): Hono => {
  const api = new Hono<AuthEnv>()
    .use(createAuthGuards(sessions).requireRole("supervisor"))
    .get("/spot-checks", async (c) => {
      const query = parseQuery(c, SamplesQuery);
      if (!query.ok) return c.json({ message: query.message }, query.status);
      const samples = await sampling.samples({ status: query.data.status ?? "pending" });
      return c.json({ kinds: await sampling.reports(), samples: await Promise.all(samples.map((s) => present(authoring, s))) });
    })
    .post("/spot-checks/:id/verdict", async (c) => {
      const id = parseParam(c, "id", SampleId);
      if (!id.ok) return c.json({ message: id.message }, id.status);
      const body = await parseJsonBody(c, Verdict);
      if (!body.ok) return c.json({ message: body.message }, body.status);
      const sample = await sampling.sample(id.data);
      if (!sample) return c.json({ message: "no such sample" }, 404);
      if (sample.status !== "pending") return c.json({ message: "already settled" }, 409);
      const expectedVersions = new Map(body.data.expectedVersions.map(({ id, version }) => [id, version]));
      const missing = sample.unit.find((rec) => !expectedVersions.has(rec.id));
      if (missing) return c.json({ message: `missing expected version for ${missing.table} ${missing.id}` }, 400);
      try {
        await sampling.verdict(sample.id, body.data.verdict, body.data.note ?? null, expectedVersions);
      } catch (error) {
        if (error instanceof StaleVersionError) return c.json({ message: error.message }, 409);
        throw error;
      }
      return c.json({ settled: sample.id, kinds: await sampling.reports() });
    })
    .post("/kinds/:kind/resume", async (c) => {
      const kind = parseParam(c, "kind", Kind);
      if (!kind.ok) return c.json({ message: kind.message }, kind.status);
      const body = await requireNoBody(c);
      if (!body.ok) return c.json({ message: body.message }, body.status);
      await sampling.resume(kind.data);
      return c.json({ kinds: await sampling.reports() });
    })
    .post("/re-reviews", async (c) => {
      const filter = await parseJsonBody(c, ReReview);
      if (!filter.ok) return c.json({ message: filter.message }, filter.status);
      return c.json({ queued: await sampling.reReview(filter.data) });
    });
  // why: the shell mounts a plain Hono; the guard's session variable is read only inside this app.
  return api as unknown as Hono;
};
