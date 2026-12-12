import { randomUUID } from "node:crypto";
import { createLookupsOver, type Lookup, type Lookups } from "./lookups.ts";

export const createFakeLookups = (): Lookups => {
  const all: Lookup[] = [];
  return createLookupsOver(
    {
      async append(lookup) {
        all.push(structuredClone(lookup));
      },
      async read(learnerId) {
        return structuredClone(all.filter((l) => l.learnerId === learnerId).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)));
      },
    },
    randomUUID,
  );
};
