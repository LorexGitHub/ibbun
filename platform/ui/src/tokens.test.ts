import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pillClass } from "./paper.tsx";
import { PALETTES, parseTheme } from "./theme.tsx";

const palettes = readFileSync(new URL("./palettes.css", import.meta.url), "utf8");
const ROLES = ["--p-bg", "--p-ink", "--p-accent", "--p-on-accent", "--p-quiet"];

const block = (palette: string, mode: string) => {
  const match = palettes.match(new RegExp(String.raw`\[data-palette="${palette}"\]\[data-mode="${mode}"\][^{]*\{([^}]*)\}`));
  return match?.[1] ?? "";
};

describe("palettes.css", () => {
  it.each(PALETTES.flatMap((p) => [[p.key, "light"], [p.key, "dark"]]))("gives %s in %s mode all five roles", (palette, mode) => {
    const body = block(palette, mode);
    for (const role of ROLES) expect(body, `${palette} ${mode} ${role}`).toMatch(new RegExp(String.raw`${role}:\s*oklch\(`));
  });

  it("offers no look the picker doesn't list", () => {
    const inCss = new Set([...palettes.matchAll(/data-palette="([\w-]+)"/g)].map(([, key]) => key));
    expect([...inCss].sort()).toEqual(PALETTES.map((p) => p.key).sort());
  });
});

describe("kit.css", () => {
  it("hides every browser scrollbar", () => {
    const kit = readFileSync(new URL("./kit.css", import.meta.url), "utf8");
    expect(kit).toContain("* { scrollbar-width: none; }");
    expect(kit).toContain("::-webkit-scrollbar { display: none; }");
  });

  it("gives the selected pill a look of its own", () => {
    const kit = readFileSync(new URL("./kit.css", import.meta.url), "utf8");
    const selected = pillClass(true).split(" ").at(-1);
    expect(kit).toContain(`.${selected} { background: var(--color-ink);`);
  });
});

describe("parseTheme", () => {
  it("reads a saved theme", () => {
    expect(parseTheme('{"palette":"indigo","mode":"dark"}')).toEqual({ palette: "indigo", mode: "dark" });
  });

  it.each(["1", "null", "[]", '{"palette":"snow"}', '{"palette":"snow","mode":"dark","extra":1}', '{"palette":"snow","shade":"dark"}', '{"tint":"snow","mode":"dark"}'])(
    "refuses %s as not a theme",
    (raw) => expect(() => parseTheme(raw)).toThrow("Saved theme is not a theme"),
  );

  it.each(['{"palette":"neon","mode":"dark"}', '{"palette":"snow","mode":"sepia"}'])(
    "refuses %s as naming an unknown palette or mode",
    (raw) => expect(() => parseTheme(raw)).toThrow("Saved theme names an unknown palette or mode"),
  );

  it("refuses text that is not JSON", () => expect(() => parseTheme("not json")).toThrow(SyntaxError));
});

describe("tokens.css", () => {
  const tokens = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

  it("gives --color-caution an amber for light and another for dark, apart from error", () => {
    const values = [...tokens.matchAll(/--color-caution:\s*(oklch\([^)]*\))/g)].map(([, v]) => v);
    expect(values).toHaveLength(3);
    expect(new Set(values).size).toBe(2);
    expect(tokens).toMatch(/\[data-mode="dark"\][^}]*--color-caution/);
    expect(tokens).toMatch(/:root:not\(\[data-mode\]\)[^}]*--color-caution/);
    expect(tokens).not.toMatch(/--color-caution:\s*var\(--color-error\)/);
  });
});
