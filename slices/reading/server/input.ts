import type { Context, HonoRequest } from "hono";
import { StudyItemId } from "@ibbun/shared";
import { z } from "zod";

export const MAX_BODY_BYTES = 4096;

type Rejection = { message: string; status: 400 | 413 | 415 };
type Parsed<T> = { ok: true; data: T } | { ok: false; rejection: Rejection };

export const NoQuery = z.strictObject({});
export const NoParams = z.strictObject({});
export const IdParams = z.strictObject({ id: z.uuid() });
export const CardParams = z.strictObject({ id: StudyItemId });

const check = <S extends z.ZodType>(schema: S, value: unknown): Parsed<z.infer<S>> => {
  const result = schema.safeParse(value);
  return result.success ? { ok: true, data: result.data } : { ok: false, rejection: { message: z.prettifyError(result.error), status: 400 } };
};

const bad = (message: string, status: Rejection["status"] = 400): Parsed<never> => ({ ok: false, rejection: { message, status } });

export const readInput = <Q extends z.ZodType, P extends z.ZodType>(req: HonoRequest, spec: { query: Q; params: P }): Parsed<{ query: z.infer<Q>; params: z.infer<P> }> => {
  const queries = req.queries();
  if (Object.values(queries).some((values) => values.length > 1)) return bad("a query key is repeated");
  const query = check(spec.query, Object.fromEntries(Object.entries(queries).map(([key, [value]]) => [key, value])));
  if (!query.ok) return query;
  const params = check(spec.params, req.param());
  return params.ok ? { ok: true, data: { query: query.data, params: params.data } } : params;
};

export const readBody = async <S extends z.ZodType>(req: HonoRequest, schema: S): Promise<Parsed<z.infer<S>>> => {
  if (!/^application\/json\s*(;|$)/i.test(req.header("content-type") ?? "")) return bad("send application/json", 415);
  const declared = req.header("content-length");
  if (declared !== undefined && Number(declared) > MAX_BODY_BYTES) return bad("body too large", 413);
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return bad("body too large", 413);
  try {
    return check(schema, JSON.parse(text));
  } catch {
    return bad("body is not JSON");
  }
};

export const reject = (c: Context, { rejection }: { rejection: Rejection }) => c.json({ message: rejection.message }, rejection.status);
