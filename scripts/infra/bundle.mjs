import { resolve } from "node:path";

const empty = resolve(import.meta.dirname, "empty.mjs");

export const functionBuild = {
  install: ["@node-rs/argon2"],
  // why: pg's optional native binding is never installed.
  external: ["pg-native"],
  resolve: { alias: { "./web/index.ts": empty, "./web.tsx": empty } },
  moduleTypes: { ".css": "empty" },
};

// why: opusscript reads its WebAssembly from __dirname, which a bundle does not have.
export const workerBuild = { ...functionBuild, install: [...functionBuild.install, "opusscript"] };
