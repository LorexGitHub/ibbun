import type { z } from "zod";

export const parsedAs = <S extends z.ZodType>(schema: S, value: unknown): z.output<S> => schema.parse(value);
