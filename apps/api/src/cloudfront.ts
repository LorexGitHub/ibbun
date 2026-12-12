import { isIP } from "node:net";
import { Hono } from "hono";

export const VIEWER_IP_HEADER = "x-viewer-ip";

export const behindCloudFront = (appUrl: string, api: Hono): Hono =>
  new Hono().all("*", (c) => {
    const { pathname, search } = new URL(c.req.url);
    const request = new Request(new URL(pathname + search, appUrl), c.req.raw);
    const viewer = request.headers.get(VIEWER_IP_HEADER);
    if (viewer !== null && isIP(viewer) === 0) return c.json({ message: `${VIEWER_IP_HEADER} is not an IP address` }, 400);
    request.headers.delete("x-forwarded-for");
    if (viewer !== null) request.headers.set("x-forwarded-for", viewer);
    return api.fetch(request);
  });
