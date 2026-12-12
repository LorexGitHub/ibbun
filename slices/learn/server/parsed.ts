import type { z } from "zod";

export const parsed = <S extends z.ZodType>(schema: S, value: unknown): z.infer<S> => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(`value does not match its schema:\n${result.error.message}`);
  return result.data;
};
