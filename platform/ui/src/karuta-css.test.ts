import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("karuta.css", () => {
  const css = readFileSync(new URL("./karuta.css", import.meta.url), "utf8");

  it("paints only with the look's tokens, so every look works in light and dark", () => {
    expect(css).not.toMatch(/oklch|rgb|hsl|#[0-9a-f]{3,8}\b/i);
  });
});
