import type { QueueEntry } from "@ibbun/content-graph/authoring";
import { z } from "zod";

export const entryDetail = <S extends z.ZodType>(schema: S, entry: QueueEntry, missing: string): z.output<S> => {
  const parsed = schema.safeParse(entry.detail);
  if (!parsed.success) throw new Error(`${missing}: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
};
