import { z } from "zod";
import type { DbOrTx } from "@ibbun/db";
import { LearnerId, Timestamp } from "@ibbun/shared";

/** A Word's gloss or a Grammar Point opened in a text (ADR 0019, ADR 0020). Learner data, never a Review. */
export const NewLookup = z.object({
  learnerId: LearnerId,
  kind: z.enum(["word", "grammar_point"]),
  /** The Word or Study Item ID. */
  targetId: z.uuid(),
  /** The Reading Passage it was opened in. */
  passageId: z.uuid(),
  at: Timestamp,
});
export type NewLookup = z.input<typeof NewLookup>;
export type Lookup = z.output<typeof NewLookup> & { id: string };

/** The `progress` interface for Lookups. Nothing that reads them changes Mastery or what a text may use (ADR 0023). */
export type Lookups = {
  record(lookup: NewLookup, tx?: DbOrTx): Promise<Lookup>;
  /** A Learner's Lookups, oldest first. */
  list(learnerId: LearnerId, tx?: DbOrTx): Promise<Lookup[]>;
};

/** Where Lookups keeps its records. Reads are oldest first. */
export type LookupStore = {
  append(lookup: Lookup, tx?: DbOrTx): Promise<void>;
  read(learnerId: LearnerId, tx?: DbOrTx): Promise<Lookup[]>;
};

export const createLookupsOver = (store: LookupStore, newId: () => string): Lookups => ({
  async record(input, tx) {
    const parsed = NewLookup.parse(input);
    const lookup = { ...parsed, at: new Date(parsed.at).toISOString(), id: newId() };
    await store.append(lookup, tx);
    return lookup;
  },
  list: (learnerId, tx) => store.read(learnerId, tx),
});
