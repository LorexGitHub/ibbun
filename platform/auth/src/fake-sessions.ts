import { randomUUID } from "node:crypto";
import type { LearnerSession, SessionResolver } from "./session.ts";

const COOKIE = "fake_session";
const MAX_COOKIE_HEADER = 4096;

export interface FakeSessionResolver extends SessionResolver {
  signIn(session: LearnerSession): Headers;
  signOut(headers: Headers): void;
}

const tokenOf = (headers: Headers): string | null => {
  const header = headers.get("cookie");
  if (header === null || header.length > MAX_COOKIE_HEADER) return null;
  const values: string[] = [];
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) return null;
    if (part.slice(0, separator).trim() === COOKIE) values.push(part.slice(separator + 1).trim());
  }
  const [token] = values;
  return values.length === 1 && token !== undefined ? token : null;
};

export const createFakeSessionResolver = (): FakeSessionResolver => {
  const sessions = new Map<string, LearnerSession>();
  return {
    async resolve(headers) {
      const token = tokenOf(headers);
      return token === null ? null : (sessions.get(token) ?? null);
    },
    signIn(session) {
      const token = randomUUID();
      sessions.set(token, session);
      return new Headers({ cookie: `${COOKIE}=${token}` });
    },
    signOut(headers) {
      const token = tokenOf(headers);
      if (token !== null) sessions.delete(token);
    },
  };
};
