import { z } from "zod";

export const parseStrict = <S extends z.ZodType>(schema: S, value: unknown, boundary: string): z.infer<S> => {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(`${boundary}: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
};
