import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph } from "@ibbun/content-graph";
import type { Learners } from "@ibbun/learner";
import type { Progress } from "@ibbun/progress";
import { JlptLevel, StudyItemId, type LearnerId } from "@ibbun/shared";
import { z } from "zod";
import { ExampleId, SubmitRequest } from "../contract.ts";
import { facetsOf, pickExample } from "./prompt.ts";
import { nextDueOf } from "./next-due.ts";
import { createPrompts } from "./prompts.ts";
import { ghostsOf } from "../wrap-up/ghosts.ts";
import { pickDifferent } from "../wrap-up/pick.ts";
import { limitBody, parseBody, parseParam, parseQuery } from "./boundary.ts";
import { coversFacets, detailOf, regrade, responseOf, storedFacets } from "./regrade.ts";

export type ReviewsDeps = {
  sessions: SessionResolver;
  contentGraph: ContentGraph;
  progress: Progress;
  learners: Learners;
  now: () => Date;
};

export const dueAt = async (contentGraph: ContentGraph, due: StudyItemId[], level: JlptLevel | undefined) => (level ? contentGraph.atLevel(due, level) : due);

export const DUE_LIMIT = 50;

const DueQuery = z.strictObject({ level: JlptLevel.optional() });
const NoQuery = z.strictObject({});
const WrapUpQuery = z.strictObject({ asked: z.array(ExampleId).max(DUE_LIMIT).optional() });

export const createReviewsApi = ({ sessions, contentGraph, progress, learners, now }: ReviewsDeps) => {
  const { requireLearner } = createAuthGuards(sessions);
  const { promptThrough, withPreferences, locate } = createPrompts(contentGraph, learners);

  const prompt = async (learnerId: LearnerId, id: StudyItemId) => {
    const last = (await progress.log(learnerId, id)).findLast((r) => r.exampleId);
    return promptThrough(id, (examples) => pickExample(examples, last?.exampleId));
  };

  return new Hono<AuthEnv>()
    .use(requireLearner())
    .get("/due", async (c) => {
      const { learnerId } = c.get("learner");
      const query = parseQuery(c, DueQuery);
      if (!query.ok) return query.response;
      const due = (await dueAt(contentGraph, await progress.due(learnerId, now()), query.data.level)).slice(0, DUE_LIMIT);
      const prompts = await Promise.all(due.map((id) => prompt(learnerId, id)));
      const nextDue = nextDueOf(await progress.items(learnerId), now());
      return c.json({ ...(await withPreferences(learnerId, prompts)), nextDue });
    })
    .get("/ghosts", async (c) => {
      const { learnerId } = c.get("learner");
      const query = parseQuery(c, NoQuery);
      if (!query.ok) return query.response;
      const ghosts = ghostsOf(await progress.log(learnerId), now());
      const prompts = await Promise.all(ghosts.map((g) => promptThrough(g.studyItemId, (examples) => examples.find((e) => e.id === g.exampleId))));
      return c.json(await withPreferences(learnerId, prompts));
    })
    .get("/wrap-up/:studyItemId", async (c) => {
      const { learnerId } = c.get("learner");
      const id = parseParam(c, StudyItemId, "studyItemId", "the Study Item id");
      if (!id.ok) return id.response;
      const query = parseQuery(c, WrapUpQuery, ["asked"]);
      if (!query.ok) return query.response;
      const asked = query.data.asked ?? [];
      const asking = await promptThrough(id.data, (examples) => pickDifferent(examples, asked));
      if (!asking) return c.json({ message: "no such Review" }, 404);
      return c.json(await withPreferences(learnerId, [asking]));
    })
    .post("/answer", limitBody, async (c) => {
      const { learnerId } = c.get("learner");
      const request = await parseBody(c, SubmitRequest);
      if (!request.ok) return request.response;
      const { kind, studyItemId, exampleId, facets, revealed } = request.data;
      if (kind === "srs" && !(await progress.due(learnerId, now())).includes(studyItemId)) {
        return c.json({ message: "that Review is not due; only the first answer counts" }, 409);
      }

      const found = await locate(studyItemId, exampleId);
      if (!found) return c.json({ message: "no such Review" }, 404);
      const expected = facetsOf(found.example);
      if (!coversFacets(expected, facets)) return c.json({ message: "answer every facet of the Review" }, 422);

      const results = regrade(expected, facets, revealed);
      if (!results) return c.json({ message: "that is not an answer yet" }, 422);
      const body = responseOf(results);
      await progress.record({
        learnerId,
        studyItemId,
        kind,
        passed: body.passed,
        at: now().toISOString(),
        exampleId,
        facets: storedFacets(results),
        ...detailOf(request.data),
      });
      return c.json(body);
    });
};
