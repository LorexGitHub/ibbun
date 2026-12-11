import type { Context } from "hono";
import { z } from "zod";
import { idSchema } from "@ibbun/shared";

export const QueueEntryId = idSchema("QueueEntryId");
export const SampleId = idSchema("SampleId");
export const GenerationRunId = idSchema("GenerationRunId");
export const ImportRunId = idSchema("ImportRunId");

export const MAX_BODY_BYTES = 4096;

export const Text = (max: number) => z.string().min(1).max(max).refine((text) => text.trim() !== "", "must not be blank");

type Parsed<T> = { ok: true; data: T } | { ok: false; status: 400 | 413 | 415; message: string };

const refuse = (status: 400 | 413 | 415, message: string): Parsed<never> => ({ ok: false, status, message });

export const parseQuery = <S extends z.ZodType>(c: Context, schema: S): Parsed<z.output<S>> => {
  const repeated = Object.entries(c.req.queries()).find(([, values]) => values.length > 1);
  if (repeated) return refuse(400, `${repeated[0]} is given more than once`);
  const query = schema.safeParse(c.req.query());
  return query.success ? { ok: true, data: query.data } : refuse(400, z.prettifyError(query.error));
};

export const parseParam = <S extends z.ZodType>(c: Context, name: string, schema: S): Parsed<z.output<S>> => {
  const param = schema.safeParse(c.req.param(name));
  return param.success ? { ok: true, data: param.data } : refuse(400, `${name} is not valid`);
};

const readBody = async (c: Context): Promise<Parsed<string>> => {
  const declared = Number(c.req.header("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return refuse(413, "the body is too large");
  const text = await c.req.text();
  return new TextEncoder().encode(text).length > MAX_BODY_BYTES ? refuse(413, "the body is too large") : { ok: true, data: text };
};

export const parseJsonBody = async <S extends z.ZodType>(c: Context, schema: S): Promise<Parsed<z.output<S>>> => {
  if (c.req.header("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return refuse(415, "send application/json");
  const body = await readBody(c);
  if (!body.ok) return body;
  let json: unknown;
  try {
    json = JSON.parse(body.data);
  } catch {
    return refuse(400, "the body is not valid JSON");
  }
  const parsed = schema.safeParse(json);
  return parsed.success ? { ok: true, data: parsed.data } : refuse(400, z.prettifyError(parsed.error));
};

export const requireNoBody = async (c: Context): Promise<Parsed<null>> => {
  const body = await readBody(c);
  if (!body.ok) return body;
  return body.data === "" ? { ok: true, data: null } : refuse(400, "this takes no body");
};
