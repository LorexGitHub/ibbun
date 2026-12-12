import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";

export const MAX_BODY_BYTES = 1024 * 1024;

const BODY_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const JSON_TYPE = /^application\/json(?:\s*;\s*charset=utf-8)?$/i;

export const sizeLimit = bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: (c) => c.json({ message: `Request body is larger than ${MAX_BODY_BYTES} bytes` }, 413),
});

export const jsonBodiesOnly = createMiddleware(async (c, next) => {
  if (BODY_METHODS.has(c.req.method) && c.req.raw.body !== null && !JSON_TYPE.test(c.req.header("content-type") ?? "")) {
    return c.json({ message: "Content-Type must be application/json" }, 415);
  }
  await next();
});
