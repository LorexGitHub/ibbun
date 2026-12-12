import { z } from "zod";
import { LearnerSession, type SessionResolver } from "@ibbun/auth";
import type { Learners } from "./learners.ts";
import { PreferencesChange } from "./preferences.ts";

export const PREFERENCES_PATH = "/api/auth/preferences";
export const MAX_BODY_BYTES = 1024;

const reply = (status: number, message: string) => Response.json({ message }, { status });

const readChange = async (request: Request): Promise<{ change: PreferencesChange } | Response> => {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return reply(415, "send application/json");
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  const text = await request.text();
  if (declared > MAX_BODY_BYTES || Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) return reply(413, "body too large");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return reply(400, "body is not JSON");
  }
  const change = PreferencesChange.safeParse(json);
  return change.success ? { change: change.data } : reply(400, z.prettifyError(change.error));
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
  const read = await readChange(request);
  if (read instanceof Response) return read;
  return Response.json(await learners.changePreferences(learnerId, read.change));
};
