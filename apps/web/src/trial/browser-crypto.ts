import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

// why: vite.config.ts serves this as node:crypto, so core's in-memory modules run in the page
export const randomUUID = () => crypto.randomUUID();

export const createHash = (_algorithm: "sha256") => ({
  update: (text: string) => ({ digest: (_encoding: "hex") => bytesToHex(sha256(utf8ToBytes(text))) }),
});
