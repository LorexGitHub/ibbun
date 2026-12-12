import { z } from "zod";

export const parseOrThrow = <S extends z.ZodType>(schema: S, value: unknown): z.output<S> => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(z.prettifyError(result.error));
  return result.data;
};

// why: a third party adds keys over time; keep only the keys we read, then parse those strictly.
export const reads = <T extends z.ZodObject>(schema: T) =>
  z
    .record(z.string(), z.unknown())
    .transform((record) => Object.fromEntries(Object.keys(schema.shape).filter((key) => key in record).map((key) => [key, record[key]])))
    .pipe(schema);
