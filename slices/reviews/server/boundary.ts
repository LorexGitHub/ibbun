import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

export const MAX_BODY_BYTES = 8 * 1024;

export type Parsed<T> = { ok: true; data: T } | { ok: false; response: Response };

const refuse = (c: Context, status: 400 | 413 | 415, message: string): Parsed<never> => ({ ok: false, response: c.json({ message }, status) });

export const limitBody = bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ message: "request body too large" }, 413) });

export const parseBody = async <S extends z.ZodType>(c: Context, schema: S): Promise<Parsed<z.output<S>>> => {
  if (c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return refuse(c, 415, "send application/json");
  const json: unknown = await c.req.json().catch(() => undefined);
  const result = schema.safeParse(json);
  return result.success ? { ok: true, data: result.data } : refuse(c, 400, json === undefined ? "body is not valid JSON" : z.prettifyError(result.error));
};

export const parseQuery = <S extends z.ZodType>(c: Context, schema: S, repeatable: readonly string[] = []): Parsed<z.output<S>> => {
  const grouped = Object.entries(c.req.queries()).map(([key, values]) => [key, repeatable.includes(key) || values.length !== 1 ? values : values[0]]);
  const result = schema.safeParse(Object.fromEntries(grouped));
  return result.success ? { ok: true, data: result.data } : refuse(c, 400, z.prettifyError(result.error));
};

export const parseParam = <S extends z.ZodType>(c: Context, schema: S, name: string, label: string): Parsed<z.output<S>> => {
  const result = schema.safeParse(c.req.param(name));
  return result.success ? { ok: true, data: result.data } : refuse(c, 400, `${label} is not valid`);
};
