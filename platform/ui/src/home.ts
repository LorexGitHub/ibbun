import { createContext, useContext, type ReactNode } from "react";

export type Waiting = Readonly<Record<string, number>>;

export type Home = {
  resting: boolean;
  beside: ReactNode;
  begin: (path: string) => void;
  waiting: (counts: Waiting) => void;
};

export const HomeContext = createContext<Home>({ resting: false, beside: null, begin: () => undefined, waiting: () => undefined });

export const useHome = (): Home => useContext(HomeContext);
