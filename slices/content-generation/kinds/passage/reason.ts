import type { z } from "zod";
import { parseStrict } from "../../parse.ts";

export class InvalidReason extends Error {}

export const reasonCodec = <S extends z.ZodType>(prefix: string, schema: S) => ({
  reasonOf: (context: z.output<S>): string => prefix + JSON.stringify(context),
  contextOf: (reason: string): z.output<S> | null => {
    if (!reason.startsWith(prefix)) return null;
    let json: unknown;
    try {
      json = JSON.parse(reason.slice(prefix.length));
    } catch {
      throw new InvalidReason(`${prefix.trim()} context is not JSON`);
    }
    try {
      return parseStrict(schema, json, `${prefix.trim()} context`);
    } catch (error) {
      throw new InvalidReason(error instanceof Error ? error.message : String(error));
    }
  },
});
