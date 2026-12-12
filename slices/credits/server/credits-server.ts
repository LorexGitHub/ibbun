import { z } from "zod";
import { createContentGraph, type ContentGraph } from "@ibbun/content-graph";
import { createDb } from "@ibbun/db";
import { creditsApi } from "./credits-api.ts";

const DatabaseUrl = z.string().regex(/^\S+$/).pipe(z.url({ protocol: /^postgres(ql)?$/ }).max(2048));

let graph: ContentGraph | undefined;

export const liveGraph = () => {
  const url = DatabaseUrl.safeParse(process.env.DATABASE_URL);
  if (!url.success) throw new Error(`DATABASE_URL is not a postgres URL: ${z.prettifyError(url.error)}`);
  return (graph ??= createContentGraph(createDb(url.data, { max: 2 })));
};

export const api = creditsApi(liveGraph);
