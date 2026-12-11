import { Hono } from "hono";
import { SHOWCASE_OFF_SLICES } from "@ibbun/shared";
import { checkSlices, loadServerParts, type ServerContext, type Slice } from "@ibbun/slice";
import { onError, onNotFound } from "./errors.ts";
import { jsonBodiesOnly, sizeLimit } from "./limits.ts";

export type AppOptions = {
  authHandler?: (request: Request) => Promise<Response>;
  showcase?: boolean;
};

export const createApp = async (slices: Slice[], ctx: ServerContext, { authHandler, showcase = false }: AppOptions = {}): Promise<Hono> => {
  const app = new Hono();
  app.onError(onError);
  app.notFound(onNotFound);
  app.use("/api/*", sizeLimit, jsonBodiesOnly);
  app.get("/api/health", (c) => c.json({ ok: true }));
  if (authHandler) app.on(["GET", "POST", "PUT"], "/api/auth/*", (c) => authHandler(c.req.raw));
  const served = showcase ? slices.filter((s) => !SHOWCASE_OFF_SLICES.includes(s.name)) : slices;
  for (const { slice, part } of await loadServerParts(checkSlices(served), ctx)) {
    if (part.api) app.route(`/api/${slice.name}`, part.api);
  }
  return app;
};
