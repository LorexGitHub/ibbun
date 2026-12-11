import { z } from "zod";

export const parseStrict = <S extends z.ZodType>(schema: S, value: unknown, what: string): z.output<S> => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(`${what}: ${z.prettifyError(result.error)}`);
  return result.data;
};

export const nonBlank = (max: number) => z.string().min(1).max(max).regex(/\S/, "must not be blank");

export const Instant = z.date();
export const RowId = z.uuid();
