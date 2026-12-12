import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

export const onError = (error: Error, c: Context) => {
  if (error instanceof HTTPException) return c.json({ message: error.message }, error.status);
  console.error(error);
  return c.json({ message: "Internal server error" }, 500);
};

export const onNotFound = (c: Context) => c.json({ message: "Not found" }, 404);
