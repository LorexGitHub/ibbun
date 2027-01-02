import { useEffect, useSyncExternalStore } from "react";
import { GrabCard } from "./karuta.tsx";
import { t } from "./words.ts";

export const PALETTES = [
  { key: "tatami", name: "Tatami", glyph: "畳", note: "Rush mat, paper, a green edge." },
  { key: "indigo", name: "Indigo", glyph: "藍", note: "Dyed blue cloth." },
  { key: "felt", name: "Red felt", glyph: "緋", note: "The red of a tea ceremony." },
  { key: "snow", name: "Snow", glyph: "雪", note: "White paper and ink." },
] as const;

const RETIRED: readonly unknown[] = ["ai", "shu", "matcha", "sakura", "shiro-kuro"];

export type PaletteKey = (typeof PALETTES)[number]["key"];
export type ThemeMode = "light" | "dark" | "system";
export type Theme = { palette: PaletteKey; mode: ThemeMode };

export const MODES = [
  { key: "light", label: "Light", short: "Light", glyph: "明" },
  { key: "dark", label: "Dark", short: "Dark", glyph: "暗" },
  { key: "system", label: "Match my device", short: "Device", glyph: "機" },
] as const satisfies readonly { key: ThemeMode; label: string; short: string; glyph: string }[];

const KEY = "ibbun.theme";
const DEFAULT: Theme = { palette: "tatami", mode: "system" };

const paletteKey = (value: unknown) => PALETTES.find((p) => p.key === value)?.key;
const modeKey = (value: unknown) => MODES.find((m) => m.key === value)?.key;

export const parseTheme = (raw: string): Theme => {
  const saved: unknown = JSON.parse(raw);
  if (typeof saved !== "object" || saved === null || !("palette" in saved) || !("mode" in saved) || Object.keys(saved).length !== 2) throw new Error("Saved theme is not a theme");
  const palette = RETIRED.includes(saved.palette) ? DEFAULT.palette : paletteKey(saved.palette);
  const mode = modeKey(saved.mode);
  if (palette === undefined || mode === undefined) throw new Error("Saved theme names an unknown palette or mode");
  return { palette, mode };
};

const read = (): Theme => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === null ? DEFAULT : parseTheme(raw);
  } catch {
    return DEFAULT;
  }
};

let current: Theme = typeof window === "undefined" ? DEFAULT : read();
const listeners = new Set<() => void>();
const dark = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;

export const applyTheme = (theme: Theme = current) => {
  const root = document.documentElement;
  root.dataset.palette = theme.palette;
  root.dataset.mode = theme.mode === "system" ? (dark() ? "dark" : "light") : theme.mode;
};

export const setTheme = (change: Partial<Theme>) => {
  current = { ...current, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
  }
  applyTheme();
  listeners.forEach((l) => l());
};

type ViewTransitions = { startViewTransition?: (update: () => void) => unknown };

export const revealTheme = (change: Partial<Theme>, from?: Element) => {
  const doc = document as Document & ViewTransitions;
  if (!doc.startViewTransition || !from) return setTheme(change);
  const box = from.getBoundingClientRect();
  doc.documentElement.style.setProperty("--reveal-x", `${box.left + box.width / 2}px`);
  doc.documentElement.style.setProperty("--reveal-y", `${box.top + box.height / 2}px`);
  doc.startViewTransition(() => setTheme(change));
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useTheme = (): Theme => useSyncExternalStore(subscribe, () => current, () => DEFAULT);

export const useSystemModeSync = () => {
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => current.mode === "system" && applyTheme();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
};

const Swatch = ({ palette, mode }: { palette: PaletteKey; mode: "light" | "dark" }) => (
  <span className="swatch" data-palette={palette} data-mode={mode} aria-hidden="true">
    <span className="swatch-card">
      <GrabCard pattern="ながら" />
    </span>
  </span>
);

export const ThemePicker = () => {
  const theme = useTheme();
  const shown = theme.mode === "dark" || (theme.mode === "system" && dark()) ? "dark" : "light";
  return (
    <div className="theme-picker">
      <div role="radiogroup" aria-label={t("Look")} className="theme-looks">
        {PALETTES.map((p) => (
          <button
            key={p.key}
            type="button"
            role="radio"
            aria-checked={theme.palette === p.key}
            className="theme-look"
            onClick={(e) => revealTheme({ palette: p.key }, e.currentTarget)}
          >
            <Swatch palette={p.key} mode={shown} />
            <span className="theme-look-name">
              {t(p.name)} <span lang="ja">{p.glyph}</span>
            </span>
            <span className="theme-look-note">{t(p.note)}</span>
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label={t("Mode")} className="theme-modes">
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            role="radio"
            aria-checked={theme.mode === m.key}
            aria-label={t(m.label)}
            title={t(m.label)}
            className="theme-mode"
            onClick={(e) => revealTheme({ mode: m.key }, e.currentTarget)}
          >
            <span className="theme-mode-glyph" lang="ja" aria-hidden="true">{m.glyph}</span>
            <span aria-hidden="true">{t(m.label)}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
