import { z } from "zod";

export const ErrorBody = z.strictObject({ message: z.string().min(1).max(2000) });
export type ErrorBody = z.infer<typeof ErrorBody>;

export const errorBody = (message: string): ErrorBody => ({ message });

export type StrictQueryResult<S extends z.ZodType> =
  | { success: true; data: z.infer<S> }
  | { success: false; message: string };

export const parseStrictQuery = <S extends z.ZodType>(
  schema: S,
  params: URLSearchParams,
): StrictQueryResult<S> => {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key)) return { success: false, message: `Duplicate query key: ${key}` };
    seen.add(key);
  }
  const parsed = schema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return { success: false, message: z.prettifyError(parsed.error) };
  return { success: true, data: parsed.data };
};
