import { createAhead } from "./ahead.ts";
import { withBodyHash } from "./body-hash.ts";
import { createGate } from "./trial/gate.ts";

export const gate = createGate(withBodyHash(globalThis.fetch.bind(globalThis), location.origin), location.origin);
export const ahead = createAhead(gate.fetch, location.origin);

// why: imported first in main.tsx so no module keeps its own reference to the unwrapped fetch
globalThis.fetch = ahead.fetch;
