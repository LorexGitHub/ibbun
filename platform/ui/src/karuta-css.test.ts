import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SHUT_MS } from "./doors.tsx";

describe("karuta.css", () => {
  const css = readFileSync(new URL("./karuta.css", import.meta.url), "utf8");

  it("shuts the doors in the time a passage waits", () => {
    expect(css).toContain(`.doors[data-shut] > span { translate: 0; visibility: visible; transition: translate ${SHUT_MS}ms`);
  });

  it("paints only with the look's tokens, so every look works in light and dark", () => {
    expect(css).not.toMatch(/oklch|rgb|hsl|#[0-9a-f]{3,8}\b/i);
  });
});
