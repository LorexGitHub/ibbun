import { useState, type Dispatch, type SetStateAction } from "react";

export const LEAVE_MS = 280;

const UNANSWERED = "ibbun did not answer. Reload the page to see what was saved.";

const pause = () => new Promise((done) => setTimeout(done, LEAVE_MS));

export const useLeaving = <T extends { error?: string }>(show: Dispatch<SetStateAction<T>>) => {
  const [leaving, setLeaving] = useState<readonly string[]>([]);
  const leave = async (id: string, act: () => Promise<T>) => {
    setLeaving((ids) => [...ids, id]);
    const answer = act().then((next) => () => next, () => (now: T) => ({ ...now, error: UNANSWERED }));
    const [next] = await Promise.all([answer, pause()]);
    show(next);
    setLeaving((ids) => ids.filter((other) => other !== id));
  };
  return { leaving, leave };
};
