import { Hono } from "hono";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { AnswerFlags } from "@ibbun/content-graph/flags";
import type { Progress, Review } from "@ibbun/progress";
import { limitBody, parseBody } from "../server/boundary.ts";
import { FlagRequest } from "./contract.ts";

export type FlagsDeps = { sessions: SessionResolver; progress: Progress; answerFlags: AnswerFlags };

const ASKED: readonly string[] = ["srs", "wrap-up", "ghost"];

type Flaggable = { input: string };

const flaggable = (review: Review, facet: string): Flaggable | { refusal: string } => {
  const graded = review.facets.find((f) => f.facet === facet);
  if (!graded) return { refusal: "that facet was not graded" };
  if (graded.outcome === "pass") return { refusal: "that answer was marked right" };
  if (review.revealed || !graded.rawInput.trim()) return { refusal: "there was no typed answer to flag" };
  return { input: graded.rawInput };
};

export const createFlagsApi = ({ sessions, progress, answerFlags }: FlagsDeps) =>
  new Hono<AuthEnv>().use(createAuthGuards(sessions).requireLearner()).post("/flag", limitBody, async (c) => {
    const { learnerId } = c.get("learner");
    const request = await parseBody(c, FlagRequest);
    if (!request.ok) return request.response;
    const { studyItemId, exampleId, facet } = request.data;

    const review = (await progress.log(learnerId, studyItemId)).findLast((r) => ASKED.includes(r.kind) && r.exampleId === exampleId);
    if (!review) return c.json({ message: "no such Review" }, 404);
    const found = flaggable(review, facet);
    if ("refusal" in found) return c.json({ message: found.refusal }, 422);

    await answerFlags.flag({ exampleId, reviewId: review.id, facet, input: found.input });
    return c.json({ flagged: true }, 201);
  });
