import type { Plugin } from "vite";

const EMPTY = "\0no-server-part";

export const noServerParts: Plugin = {
  name: "no-server-parts",
  apply: "build",
  enforce: "pre",
  resolveId: (source, importer) => (importer?.endsWith("/register.ts") && source.startsWith("./server/") ? EMPTY : null),
  load: (id) => (id === EMPTY ? "export default undefined;" : null),
};
