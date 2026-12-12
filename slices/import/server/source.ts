import { createHash } from "node:crypto";
import type { Dataset, Records } from "@ibbun/content-graph/authoring";

export type RawFile = { name: string; bytes: Uint8Array };

export type Source<D extends Dataset = Dataset> = {
  dataset: D;
  latest(): Promise<string>;
  download(version: string): Promise<RawFile[]>;
  parse(files: RawFile[]): Records[D][] | Promise<Records[D][]>;
};

export const checksum = (files: RawFile[]): string => {
  const hash = createHash("sha256");
  for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name))) hash.update(file.name).update("\0").update(file.bytes);
  return hash.digest("hex");
};
