import { createContext, useContext } from "react";
import { createLearnerClient, type LearnerClient, type Result } from "@ibbun/learner/client";
import type { ActiveLevels } from "../contract.ts";

/** Screens read the client from here, so tests can hand them a fake. */
export const ClientContext = createContext<LearnerClient>(createLearnerClient());

export const useClient = (): LearnerClient => useContext(ClientContext);

/** The Learner's Active Levels, as the account slice's own API gives them. */
export type LevelsClient = {
  get(): Promise<Result<ActiveLevels>>;
  save(levels: ActiveLevels["levels"]): Promise<Result<ActiveLevels>>;
};

const call = async (fetcher: typeof fetch, init?: RequestInit): Promise<Result<ActiveLevels>> => {
  const response = await fetcher("/api/account/active-levels", { credentials: "same-origin", ...init });
  const json = await response.json().catch(() => null);
  return response.ok ? { ok: true, data: json as ActiveLevels } : { ok: false, status: response.status, message: json?.message || response.statusText };
};

export const createLevelsClient = (fetcher: typeof fetch = globalThis.fetch.bind(globalThis)): LevelsClient => ({
  get: () => call(fetcher),
  save: (levels) => call(fetcher, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ levels }) }),
});

export const LevelsContext = createContext<LevelsClient>(createLevelsClient());

export const useLevels = (): LevelsClient => useContext(LevelsContext);
