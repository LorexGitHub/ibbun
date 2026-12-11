import { withBodyHash } from "./body-hash.ts";

// why: imported first in main.tsx so no module keeps its own reference to the unwrapped fetch
globalThis.fetch = withBodyHash(globalThis.fetch.bind(globalThis), location.origin);
