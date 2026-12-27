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

  it("has no frosted glass left: the dock is printed on the sea", () => {
    expect(palettes).not.toContain("--p-glass");
    expect(readFileSync(new URL("./tokens.css", import.meta.url), "utf8")).not.toContain("glass");
  });

  it("offers no look the picker doesn't list", () => {
    const inCss = new Set([...palettes.matchAll(/data-palette="([\w-]+)"/g)].map(([, key]) => key));
    expect([...inCss].sort()).toEqual(PALETTES.map((p) => p.key).sort());
  });
});

describe("kit.css", () => {
  it("gives the selected pill a look of its own", () => {
    const kit = readFileSync(new URL("./kit.css", import.meta.url), "utf8");
    const selected = pillClass(true).split(" ").at(-1);
    expect(kit).toContain(`.${selected} { background: var(--color-ink);`);
  });
});

describe("tide.css", () => {
  const tide = readFileSync(new URL("./tide.css", import.meta.url), "utf8");

  it("draws the sea in the accent, the back wave as the accent half into the page, dry type in ink and wet type in on-accent", () => {
    expect(tide).toContain(".tide-front { fill: var(--color-accent); }");
    expect(tide).toContain(".tide-back { fill: color-mix(in oklab, var(--color-accent), var(--color-paper)); }");
    expect(tide).toContain(".tide-dry { color: var(--color-ink); }");
    expect(tide).toContain(".tide-wet { color: var(--color-accent-ink); }");
  });

  it("paints only with the palette's tokens, so every look works in light and dark", () => {
    const paints = [...tide.matchAll(/[{;]\s*(?:color|fill|background):\s*([^;}]+)/g)].map(([, value]) => value!.trim());
    expect(paints.length).toBeGreaterThan(8);
    for (const value of paints) expect(value).toMatch(/^(inherit|var\(--color-[\w-]+\)|color-mix\(in oklab, var\(--color-[\w-]+\), var\(--color-[\w-]+\)\))$/);
    expect(tide).not.toMatch(/oklch|rgb|hsl/);
  });

  it("hides every browser scrollbar", () => {
    expect(tide).toContain("* { scrollbar-width: none; }");
    expect(tide).toContain("::-webkit-scrollbar { display: none; }");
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

describe("motion.css", () => {
  it("leaves no transform on a screen once it has arrived, so its fixed seabed stays pinned to the window", () => {
    const motion = readFileSync(new URL("./motion.css", import.meta.url), "utf8");
    const rule = motion.split(/\r?\n/).find((line) => line.startsWith(".app-main > *"));
    expect(rule).toContain("ma-rise");
    expect(rule).toMatch(/\bbackwards;/);
    expect(rule).not.toMatch(/\b(both|forwards)\b/);
  });
});

describe("tide.css band", () => {
  it("lets clicks through the footer to the band's primary action", () => {
    const tide = readFileSync(new URL("./tide.css", import.meta.url), "utf8");
    expect(tide).toContain(".app-dock .app-footer { pointer-events: none; }");
  });
});

describe("tokens.css", () => {
  const tokens = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

  it("gives --color-caution an amber for light and another for dark, apart from success and error", () => {
    const values = [...tokens.matchAll(/--color-caution:\s*(oklch\([^)]*\))/g)].map(([, v]) => v);
    expect(values).toHaveLength(3);
    expect(new Set(values).size).toBe(2);
    expect(tokens).toMatch(/\[data-mode="dark"\][^}]*--color-caution/);
    expect(tokens).toMatch(/:root:not\(\[data-mode\]\)[^}]*--color-caution/);
    expect(tokens).not.toMatch(/--color-caution:\s*var\(--color-(success|error)\)/);
  });
});
