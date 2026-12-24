import { useEffect, useState } from "react";
import type { BatchTextStatus } from "../contract.ts";
import type { LearnApi } from "./learn-client.ts";

export type Waited = BatchTextStatus | { status: "late" };

export const useBatchText = (api: LearnApi, ids: string[], waitMs: number, pollMs: number): Waited => {
  const [waited, setWaited] = useState<Waited>({ status: "writing" });
  useEffect(() => {
    let live = true;
    const deadline = Date.now() + waitMs;
    const hear = (status: BatchTextStatus) => {
      if (!live) return;
      if (status.status === "ready") return setWaited(status);
      if (Date.now() >= deadline) return setWaited({ status: "late" });
      setWaited(status);
      setTimeout(ask, pollMs);
    };
    const ask = () => void api.text(ids).then(hear, () => live && setWaited({ status: "late" }));
    ask();
    return () => {
      live = false;
    };
  }, [api, ids.join(","), waitMs, pollMs]);
  return waited;
};
