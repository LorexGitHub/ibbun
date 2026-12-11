import { createLearnerClient } from "@ibbun/learner/client";
import { useEffect, useState } from "react";
import type { Who } from "./places.ts";

export const client = createLearnerClient();

export const useWho = (navigation: string) => {
  const [who, setWho] = useState<Who>({ state: "loading" });
  useEffect(() => {
    let live = true;
    const settle = (next: Who) => live && setWho(next);
    client.session().then(
      (r) => settle(r.ok && r.data ? { state: "in", learner: r.data } : { state: "out" }),
      () => settle({ state: "out" }),
    );
    return () => {
      live = false;
    };
  }, [navigation]);
  return [who, setWho] as const;
};
