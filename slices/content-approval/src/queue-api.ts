import { Hono } from "hono";
import { z } from "zod";
import { createAuthGuards, type AuthEnv, type SessionResolver } from "@ibbun/auth";
import { QUEUE_REASONS, type Authoring, type QueueEntry, type QueueReason } from "@ibbun/content-graph/authoring";
import { GenerationRunId, ImportRunId, parseParam, parseQuery, QueueEntryId, requireNoBody } from "./http.ts";

export const LANES = ["supervisor", "reviewer"] as const;
export type Lane = (typeof LANES)[number];

export const OPERATIONAL: readonly QueueReason[] = ["breaker tripped", "budget exhausted", "generation failed", "staleness alarm"];

const laneOf = (reason: QueueReason): Lane => (OPERATIONAL.includes(reason) ? "supervisor" : "reviewer");

const present = (e: QueueEntry) => ({ ...e, lane: laneOf(e.reason), at: e.at.toISOString() });

const QueueQuery = z.strictObject({
  reason: z.enum(QUEUE_REASONS).optional(),
  lane: z.enum(LANES).optional(),
  generationRunId: GenerationRunId.optional(),
  importRunId: ImportRunId.optional(),
});

export const createQueueApi = ({ authoring, sessions }: { authoring: Authoring; sessions: SessionResolver }): Hono => {
  const api = new Hono<AuthEnv>()
    .use(createAuthGuards(sessions).requireRole("supervisor"))
    .get("/queue", async (c) => {
      const query = parseQuery(c, QueueQuery);
      if (!query.ok) return c.json({ message: query.message }, query.status);
      const { lane, ...filter } = query.data;
      const entries = (await authoring.queue(filter)).filter((e) => !lane || laneOf(e.reason) === lane).map(present);
      return c.json({ reasons: QUEUE_REASONS, entries });
    })
    .post("/queue/:id/resolve", async (c) => {
      const id = parseParam(c, "id", QueueEntryId);
      if (!id.ok) return c.json({ message: id.message }, id.status);
      const body = await requireNoBody(c);
      if (!body.ok) return c.json({ message: body.message }, body.status);
      const [entry] = await authoring.rows("queueEntry", { id: id.data });
      if (!entry) return c.json({ message: "no such queue entry" }, 404);
      await authoring.resolve(entry.id);
      return c.json({ resolved: entry.id });
    });
  // why: the shell mounts a plain Hono; the guard's session variable is read only inside this app.
  return api as unknown as Hono;
};
