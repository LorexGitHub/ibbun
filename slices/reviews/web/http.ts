import { useEffect, useState } from "react";
import { z } from "zod";
import { parsed } from "../parse.ts";

const ErrorBody = z.strictObject({ message: z.string() }).optional();

export const BASE = "/api/reviews";

export const call = async (path: string, init?: RequestInit): Promise<unknown> => {
  const response = await fetch(`${BASE}${path}`, { credentials: "same-origin", ...init });
  if (!response.ok) {
    const body = ErrorBody.safeParse(await response.json().catch(() => undefined));
    throw new Error((body.success && body.data?.message) || response.statusText);
  }
  return response.json();
};

export const postJson = (path: string, body: unknown) =>
  call(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const useLoaded = <T,>(load: () => Promise<T>): { data: T | null; failed: string | null } => {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    load().then(setData, (e: Error) => setFailed(e.message));
  }, [load]);
  return { data, failed };
};
