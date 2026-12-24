import { createContext, useContext } from "react";

export type Trial = { active: boolean; start: () => Promise<void> };

export const TrialContext = createContext<Trial>({
  active: false,
  start: async () => {
    throw new Error("This page has no trial.");
  },
});

export const useTrial = (): Trial => useContext(TrialContext);
