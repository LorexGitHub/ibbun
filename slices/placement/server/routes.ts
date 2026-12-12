import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import type { ContentGraph } from "@ibbun/content-graph";
import type { Progress } from "@ibbun/progress";
import { JlptLevel, type LearnerId } from "@ibbun/shared";
import { MAX_SUBMITTED_POINTS, PlacementSubmission, type PlacementItem, type PlacementList, type PlacementResult } from "../contract.ts";

export type Transact = <T>(work: (tx?: Parameters<Progress["record"]>[1]) => Promise<T>) => Promise<T>;

export type PlacementDeps = {
  graph: ContentGraph;
  progress: Progress;
  sessions: SessionResolver;
  transact: Transact;
  now?: () => Date;
};

const Params = z.strictObject({ level: JlptLevel });
const NoQuery = z.strictObject({});
// why: a submission holds at most MAX_SUBMITTED_POINTS uuids; 64 bytes each covers quoting and separators
const MAX_BODY_BYTES = MAX_SUBMITTED_POINTS * 64 + 1024;

const badRequest = (c: Context, error: z.ZodError) => c.json({ message: z.prettifyError(error) }, 400);

const parseRequest = (c: Context) => {
  const params = Params.safeParse(c.req.param());
  if (!params.success) return { error: badRequest(c, params.error) };
  const hasDuplicateKey = Object.values(c.req.queries()).some((values) => values.length > 1);
  const query = NoQuery.safeParse(c.req.query());
  if (hasDuplicateKey || !query.success) return { error: c.json({ message: "this route takes no query parameters" }, 400) };
  return { level: params.data.level };
};

export const createPlacementApi = ({ graph, progress, sessions, transact, now = () => new Date() }: PlacementDeps) => {
  const { requireLearner } = createAuthGuards(sessions);

  const levelItems = async (level: JlptLevel, learnerId: LearnerId): Promise<PlacementItem[]> => {
    const [points, known] = await Promise.all([graph.levelList(level, "grammar_point"), progress.known(learnerId)]);
    const knownIds = new Set(known);
    return Promise.all(
      points.map(async (point) => {
        const first = (await graph.studyItem(point.id))?.examples[0];
        return {
          id: point.id,
          pattern: point.label,
          meaning: point.meaning ?? "",
          example: first ? { text: first.sentence.text, target: first.target } : null,
          known: knownIds.has(point.id),
        };
      }),
    );
  };

  return new Hono<AuthEnv>()
    .get("/:level", requireLearner(), async (c) => {
      const request = parseRequest(c);
      if (request.error) return request.error;
      const body: PlacementList = { level: request.level, items: await levelItems(request.level, c.get("learner").learnerId) };
      return c.json(body);
    })
    .post(
      "/:level",
      requireLearner(),
      bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ message: "request body is too large" }, 413) }),
      async (c) => {
      const request = parseRequest(c);
      if (request.error) return request.error;
      const level = request;
      if (c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
        return c.json({ message: "content-type must be application/json" }, 415);
      }
      let raw: unknown;
      try {
        raw = await c.req.json();
      } catch {
        return c.json({ message: "body must be valid JSON" }, 400);
      }
      const submission = PlacementSubmission.safeParse(raw);
      if (!submission.success) return badRequest(c, submission.error);

      const { learnerId } = c.get("learner");
      const items = new Map((await levelItems(level.level, learnerId)).map((i) => [i.id, i]));
      const ticked = submission.data.studyItemIds;
      if (ticked.some((id) => !items.has(id))) return c.json({ message: "a ticked Grammar Point is not on this level" }, 400);

      const fresh = ticked.filter((id) => !items.get(id)!.known);
      const at = now().toISOString();
      await transact(async (tx) => {
        for (const studyItemId of fresh) {
          await progress.record({ learnerId, studyItemId, kind: "manual", passed: true, at, source: "placement" }, tx);
        }
      });
      const body: PlacementResult = { recorded: fresh.length };
      return c.json(body);
      },
    );
};
