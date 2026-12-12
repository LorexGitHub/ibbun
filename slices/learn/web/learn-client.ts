import type { JlptLevel } from "@ibbun/shared";
import { z } from "zod";
import { parsed } from "../server/parsed.ts";
import { levelQuery } from "@ibbun/ui";
import { Batch, BatchTextStart, BatchTextStatus, CompleteResponse, LookupView, State, type CompleteRequest, type Level } from "../contract.ts";

const BASE = "/api/learn";

const ErrorBody = z.strictObject({ message: z.string() });

const call = async (path: string, init?: RequestInit): Promise<unknown> => {
  const response = await fetch(`${BASE}${path}`, { credentials: "same-origin", ...init });
  if (!response.ok) {
    const body = ErrorBody.safeParse(await response.json().catch(() => null));
    const message = body.success ? body.data.message : undefined;
    throw new Error(message ?? (response.status >= 500 ? "Learn could not load. Nothing you did caused this; try again in a moment." : response.statusText));
  }
  return response.json();
};

const send = (method: string, path: string, body: unknown) =>
  call(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export type LearnApi = {
  state: () => Promise<State>;
  batch: (level?: JlptLevel) => Promise<Batch>;
  now: (studyItemId: string) => Promise<Batch>;
  saveLevels: (levels: Level[]) => Promise<State>;
  skip: (studyItemId: string, now?: boolean) => Promise<void>;
  complete: (request: CompleteRequest) => Promise<number>;
  startText: (studyItemIds: string[]) => Promise<boolean>;
  text: (studyItemIds: string[]) => Promise<BatchTextStatus>;
  markRead: (textId: string) => Promise<void>;
  lookUp: (wordId: string) => Promise<LookupView>;
};

export const learnApi: LearnApi = {
  state: async () => parsed(State, await call("/state")),
  batch: async (level) => parsed(Batch, await call(`/batch${levelQuery(level)}`)),
  now: async (studyItemId) => parsed(Batch, await call(`/now/${encodeURIComponent(studyItemId)}`)),
  saveLevels: async (levels) => parsed(State, await send("PUT", "/levels", { levels })),
  skip: async (studyItemId, now) => void (await send("POST", "/skip", { studyItemId, now })),
  complete: async (request) => parsed(CompleteResponse, await send("POST", "/complete", request)).recorded,
  startText: async (studyItemIds) => parsed(BatchTextStart, await send("POST", "/batch-text", { studyItemIds })).enqueued,
  text: async (studyItemIds) => parsed(BatchTextStatus, await call(`/batch-text?ids=${encodeURIComponent(studyItemIds.join(","))}`)),
  markRead: async (textId) => void (await send("POST", "/batch-text/read", { textId })),
  lookUp: async (wordId) => parsed(LookupView, await send("POST", "/lookups", { wordId })),
};
