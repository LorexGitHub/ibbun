import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("karuta.css", () => {
  const css = readFileSync(new URL("./karuta.css", import.meta.url), "utf8");
  const looks = [...css.matchAll(/\{([^{}]*--p-bg:[^{}]*)\}/g)].map(([, body]) => [...body!.matchAll(/(--[\w-]+):/g)].map(([, name]) => name).sort());

  it("sets the same colours for daylight, for lamplight and for a device in dark mode", () => {
    expect(looks).toHaveLength(3);
    expect(looks[1]).toEqual(looks[0]);
    expect(looks[2]).toEqual(looks[0]);
    expect(looks[0]).toContain("--karuta-mat");
  });

  it("paints only with tokens outside those looks", () => {
    const rules = css.replaceAll(/\{[^{}]*--p-bg:[^{}]*\}/g, "{}");
    expect(rules).not.toMatch(/oklch|rgb|hsl|#[0-9a-f]{3,8}\b/i);
  });
});
