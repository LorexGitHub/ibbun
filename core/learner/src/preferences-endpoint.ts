import { z } from "zod";
import { LearnerSession, type SessionResolver } from "@ibbun/auth";
import type { Learners } from "./learners.ts";
import { PreferencesChange } from "./preferences.ts";

export const PREFERENCES_PATH = "/api/auth/preferences";
export const MAX_BODY_BYTES = 1024;

const reply = (status: number, message: string) => Response.json({ message }, { status });
// why: the Node API server replaces the global Response, so Response.json() is no `instanceof Response` there.
const refuse = (status: number, message: string) => ({ refusal: reply(status, message) });

export const readPreferencesChange = async (request: Request): Promise<{ change: PreferencesChange } | { refusal: Response }> => {
  if (!/^\s*application\/json\s*(;|$)/i.test(String(request.headers.get("content-type")))) return refuse(415, "send application/json");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return refuse(413, "body too large");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return refuse(400, "body is not JSON");
  }
  const change = PreferencesChange.safeParse(json);
  return change.success ? { change: change.data } : refuse(400, z.prettifyError(change.error));
};

export const handlePreferences = async (
  request: Request,
  { sessions, learners, appUrl }: { sessions: SessionResolver; learners: Learners; appUrl: string },
): Promise<Response> => {
  const reading = request.method === "GET";
  if (!reading && request.method !== "PUT") return reply(405, "method not allowed");
  if (new URL(request.url).search) return reply(400, "no query parameters are accepted");
  if (!reading && request.headers.get("origin") !== appUrl) return reply(403, "wrong origin");
  const session = LearnerSession.safeParse(await sessions.resolve(request.headers));
  if (!session.success) return reply(401, "log in first");
  const { learnerId } = session.data;
  if (reading) return Response.json(await learners.preferences(learnerId));
  const read = await readPreferencesChange(request);
  if ("refusal" in read) return read.refusal;
  return Response.json(await learners.changePreferences(learnerId, read.change));
};
