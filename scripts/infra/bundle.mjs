import { resolve } from "node:path";

const empty = resolve(import.meta.dirname, "empty.mjs");

export const functionBuild = {
  install: ["@node-rs/argon2"],
  // why: pg's optional native binding is never installed.
  external: ["pg-native"],
  resolve: { alias: { "./web/index.ts": empty, "./web.tsx": empty } },
  moduleTypes: { ".css": "empty" },
  // why: the story parts read one file per World from a folder beside the bundle
  worlds: resolve(import.meta.dirname, "../../slices/content-generation/kinds/batch-text/prompt/parts/worlds"),
};

// why: the reviewer reads its rubrics from ../rubrics beside the bundle's own folder
export const workerBuild = { ...functionBuild, rubrics: resolve(import.meta.dirname, "../../slices/content-approval/rubrics") };
