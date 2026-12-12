import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import { LearnerId, Timestamp } from "@ibbun/shared";
import { parseStrict } from "./parse.ts";

export const NewLookup = z.strictObject({
  learnerId: LearnerId,
  kind: z.enum(["word", "grammar_point"]),
    targetId: z.uuid(),
    passageId: z.uuid(),
  at: Timestamp,
});
export type NewLookup = z.input<typeof NewLookup>;
export type Lookup = z.output<typeof NewLookup> & { id: string };

export type Lookups = {
  record(lookup: NewLookup, tx?: DbOrTx): Promise<Lookup>;
    list(learnerId: LearnerId, tx?: DbOrTx): Promise<Lookup[]>;
};

export type LookupStore = {
  append(lookup: Lookup, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, tx?: DbOrTx): Promise<Lookup[]>;
};

export const createLookupsOver = (store: LookupStore, newId: () => string): Lookups => ({
  async record(input, tx) {
    const parsed = parseStrict(NewLookup, input, "lookup");
    const lookup = { ...parsed, at: new Date(parsed.at).toISOString(), id: newId() };
    await store.append(lookup, tx);
    return lookup;
  },
  list: (learnerId, tx) => store.read(learnerId, tx),
});
