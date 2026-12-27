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
    const { method, headers, body, signal } = c.req.raw;
    // why: the Node server's request is not a native one, and Node 26 refuses to copy it whole; a streamed body needs duplex.
    const init: RequestInit & { duplex: "half" } = { method, headers, body, signal, duplex: "half" };
    return app.fetch(new Request(url, init));
  });
};

export const api = lazyApi(() => createReadingApi(productionDeps(process.env)));
