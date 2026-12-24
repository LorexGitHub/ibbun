import * as node from "node:crypto";
import { describe, expect, it } from "vitest";
import { createHash, randomUUID } from "./browser-crypto.ts";

describe("the browser's node:crypto", () => {
  it("hashes text as Node does", () => {
    expect(createHash("sha256").update("種:abc").digest("hex")).toBe(node.createHash("sha256").update("種:abc").digest("hex"));
  });

  it("makes a new random UUID each time", () => {
    expect(randomUUID()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(randomUUID()).not.toBe(randomUUID());
  });
});
