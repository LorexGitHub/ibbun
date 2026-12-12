import { Hono } from "hono";
import { createReadingApi } from "./reading-api.ts";
import { productionDeps } from "./production.ts";

const MOUNT = /^\/api\/reading(?=\/|$)/;

type Fetchable = { fetch: (request: Request) => Response | Promise<Response> };

export const lazyApi = (make: () => Fetchable) => {
  let built: Fetchable | undefined;
  return new Hono().all("*", (c) => {
    const app = (built ??= make());
    const url = new URL(c.req.url);
    url.pathname = url.pathname.replace(MOUNT, "") || "/";
    return app.fetch(new Request(url, c.req.raw));
  });
};

export const api = lazyApi(() => createReadingApi(productionDeps(process.env)));
