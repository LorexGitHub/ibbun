import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES } from "./theme.tsx";

const palettes = readFileSync(new URL("./palettes.css", import.meta.url), "utf8");
const karuta = readFileSync(new URL("./karuta.css", import.meta.url), "utf8");
const looks = PALETTES.flatMap(({ key }) => (["light", "dark"] as const).map((mode) => [key, mode] as const));

const rolesIn = (body: string) => new Map([...body.matchAll(/(--[\w-]+):\s*oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)/g)].map(([, role, l, c, h]) => [role!, [Number(l) / 100, Number(c), Number(h)] as const]));

const blockOf = (palette: string, mode: string) => rolesIn(palettes.match(new RegExp(String.raw`\[data-palette="${palette}"\]\[data-mode="${mode}"\][^{]*\{([^}]*)\}`))![1]!);

const luminance = ([l, chroma, hue]: readonly [number, number, number]) => {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const inGamut = (v: number) => Math.min(1, Math.max(0, v));
  return 0.2126 * inGamut(4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z) + 0.7152 * inGamut(-1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z) + 0.0722 * inGamut(-0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z);
};

const mixed = ([l1, c1, h1]: readonly [number, number, number], [l2, c2, h2]: readonly [number, number, number], share: number) => {
  const at = (c: number, h: number, turn: (angle: number) => number) => c * turn((h * Math.PI) / 180);
  const between = (one: number, other: number) => one + (other - one) * share;
  const [a, b] = [between(at(c1, h1, Math.cos), at(c2, h2, Math.cos)), between(at(c1, h1, Math.sin), at(c2, h2, Math.sin))];
  return [between(l1, l2), Math.hypot(a, b), (Math.atan2(b, a) * 180) / Math.PI] as const;
};

const contrast = (one: number, other: number) => (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);

const READ_ON = [
  ["--p-ink", "--p-bg"],
  ["--p-accent", "--p-bg"],
  ["--p-on-accent", "--p-accent"],
  ["--karuta-ink", "--karuta-mat"],
  ["--karuta-on-card", "--karuta-card"],
  ["--karuta-edge", "--karuta-card"],
  ["--karuta-miss", "--karuta-card"],
  ["--karuta-on-lacquer", "--karuta-lacquer"],
  ["--karuta-on-act", "--karuta-act"],
] as const;

describe("the looks", () => {
  it("are the four the owner chose, Tatami first", () => {
    expect(PALETTES.map((p) => p.name)).toEqual(["Tatami", "Indigo", "Red felt", "Snow"]);
  });

  it.each(looks)("set the same roles for %s in %s mode as for every other", (palette, mode) => {
    expect([...blockOf(palette, mode).keys()].sort()).toEqual([...blockOf("tatami", "light").keys()].sort());
  });

  it.each(looks)("keep every text of %s in %s mode readable, at 4.5 to 1 or more", (palette, mode) => {
    const roles = blockOf(palette, mode);
    const poor = READ_ON.map(([text, ground]) => [text, ground, contrast(luminance(roles.get(text)!), luminance(roles.get(ground)!))] as const).filter(([, , ratio]) => ratio < 4.5);
    expect(poor).toEqual([]);
  });

  it.each(looks)("keep the writing on the mat of %s in %s mode readable where the sun falls on it", (palette, mode) => {
    const roles = blockOf(palette, mode);
    const share = (Number(karuta.match(/--karuta-light: color-mix\(in oklab, var\(--karuta-mat\), var\(--karuta-card\) (\d+)%\)/)![1]) / 100) * Number(karuta.match(/\.mat-screen::before \{[^}]*opacity: ([\d.]+)/)![1]);
    const sunlit = mixed(roles.get("--karuta-mat")!, roles.get("--karuta-card")!, share);
    expect(contrast(luminance(roles.get("--karuta-ink")!), luminance(sunlit))).toBeGreaterThanOrEqual(4.5);
  });

  it("fall back to lamplight Tatami on a dark device before the look is applied", () => {
    const fallback = palettes.match(/:root:not\(\[data-mode\]\)\s*\{([^}]*)\}/)![1]!;
    expect(rolesIn(fallback)).toEqual(blockOf("tatami", "dark"));
  });
});
