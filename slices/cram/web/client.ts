import { z } from "zod";
import { CramItems, ErrorBody, Question, Verdict, type CramItem, type ItemQuery, type Submission } from "../contract.ts";
import type { StudyItemId } from "@ibbun/shared";

export type Result<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

export type CramClient = {
  items(query: ItemQuery): Promise<Result<CramItem[]>>;
  question(studyItemId: StudyItemId, after?: string): Promise<Result<Question>>;
  submit(submission: Submission): Promise<Result<Verdict>>;
};

const BASE = "/api/cram";

const send = async <S extends z.ZodType>(fetcher: typeof fetch, path: string, schema: S, init?: RequestInit): Promise<Result<z.infer<S>>> => {
  const response = await fetcher(`${BASE}${path}`, { credentials: "same-origin", ...init }).catch(() => null);
  if (!response) return { ok: false, status: 0, message: "ibbun could not be reached. Try again." };
  const json: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const parsed = schema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, status: response.status, message: "The server sent an answer this page does not understand." };
  }
  const error = ErrorBody.safeParse(json);
  return { ok: false, status: response.status, message: error.success ? error.data.message : response.statusText };
};

export const createCramClient = (fetcher: typeof fetch = globalThis.fetch.bind(globalThis)): CramClient => ({
  items: (query) => send(fetcher, `/items?${new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1]))}`, CramItems),
  question: (id, after) => send(fetcher, `/items/${id}/question${after ? `?after=${encodeURIComponent(after)}` : ""}`, Question),
  submit: (submission) => send(fetcher, "/answers", Verdict, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(submission) }),
});
