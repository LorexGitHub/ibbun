import { z } from "zod";

export const parseStrict = <S extends z.ZodType>(schema: S, input: unknown, what: string): z.output<S> => {
  const result = schema.safeParse(input);
  if (!result.success) throw new Error(`${what}: ${z.prettifyError(result.error)}`);
  return result.data;
};

export const text = (max: number) => z.string().max(max).refine((value) => value.trim() !== "", { error: "must not be blank" });
