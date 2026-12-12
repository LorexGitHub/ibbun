import { z } from "zod";
import { Hono } from "hono";
import type { ContentGraph } from "@ibbun/content-graph";
import { CreditsQuery, type CreditsResponse } from "../contract.ts";

export const creditsApi = (graph: () => Pick<ContentGraph, "credits">) =>
  new Hono().get("/", async (c) => {
    const query = CreditsQuery.safeParse(c.req.queries());
    if (!query.success) return c.json({ message: z.prettifyError(query.error) }, 400);
    const length = c.req.header("content-length");
    if (length !== undefined && length !== "0") return c.json({ message: "This route takes no body" }, 413);
    const credits = await graph().credits();
    return c.json<CreditsResponse>({
      credits: credits.map(({ name, licenceName, url, version, appliedAt }) => ({
        name,
        licenceName,
        url,
        version,
        appliedAt: appliedAt?.toISOString() ?? null,
      })),
    });
  });
