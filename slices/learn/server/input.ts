import type { Context } from "hono";
import { z } from "zod";

export const MAX_BODY_BYTES = 64 * 1024;

type Parsed<T> = { data: T } | { reject: Response };

const reject = (c: Context, message: string, status: 400 | 413 | 415): { reject: Response } => ({ reject: c.json({ message }, status) });

export const parseQuery = <S extends z.ZodType>(c: Context, schema: S): Parsed<z.infer<S>> => {
  const queries = c.req.queries();
  if (Object.values(queries).some((values) => values.length > 1)) return reject(c, "a query key was given more than once", 400);
  const query = Object.fromEntries(Object.entries(queries).map(([key, values]) => [key, values[0]]));
  const parsed = schema.safeParse(query);
  return parsed.success ? { data: parsed.data } : reject(c, z.prettifyError(parsed.error), 400);
};

export const parseParam = <S extends z.ZodType>(c: Context, name: string, schema: S): Parsed<z.infer<S>> => {
  const parsed = schema.safeParse(c.req.param(name));
  return parsed.success ? { data: parsed.data } : reject(c, z.prettifyError(parsed.error), 400);
};

export const parseBody = async <S extends z.ZodType>(c: Context, schema: S): Promise<Parsed<z.infer<S>>> => {
  if (c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return reject(c, "send the body as application/json", 415);
  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return reject(c, "the body is too large", 413);
  const text = await c.req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return reject(c, "the body is too large", 413);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return reject(c, "the body is not valid JSON", 400);
  }
  const parsed = schema.safeParse(json);
  return parsed.success ? { data: parsed.data } : reject(c, z.prettifyError(parsed.error), 400);
};
