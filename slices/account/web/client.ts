import { createContext, useContext } from "react";
import { createLearnerClient, type LearnerClient, type Result } from "@ibbun/learner/client";
import { ActiveLevels, ErrorBody } from "../contract.ts";

export const ClientContext = createContext<LearnerClient>(createLearnerClient());

export const useClient = (): LearnerClient => useContext(ClientContext);

export type LevelsClient = {
  get(): Promise<Result<ActiveLevels>>;
  save(levels: ActiveLevels["levels"]): Promise<Result<ActiveLevels>>;
};

const call = async (fetcher: typeof fetch, init?: RequestInit): Promise<Result<ActiveLevels>> => {
  const response = await fetcher("/api/account/active-levels", { credentials: "same-origin", ...init });
  const json = await response.json().catch(() => null);
  if (response.ok) {
    const parsed = ActiveLevels.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, status: 502, message: "the server sent levels in an unexpected shape" };
  }
  const error = ErrorBody.safeParse(json);
  return { ok: false, status: response.status, message: error.success ? error.data.message : response.statusText };
};

export const createLevelsClient = (fetcher: typeof fetch = globalThis.fetch.bind(globalThis)): LevelsClient => ({
  get: () => call(fetcher),
  save: (levels) => call(fetcher, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ levels }) }),
});

export const LevelsContext = createContext<LevelsClient>(createLevelsClient());

export const useLevels = (): LevelsClient => useContext(LevelsContext);
