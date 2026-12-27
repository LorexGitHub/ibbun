// @vitest-environment happy-dom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseTheme } from "./theme.tsx";

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("parseTheme", () => {
  it("reads a saved palette and mode", () => {
    expect(parseTheme('{"palette":"indigo","mode":"dark"}')).toEqual({ palette: "indigo", mode: "dark" });
  });

  it.each(["ai", "shu", "matcha", "sakura", "shiro-kuro"])("gives a device that saved the retired look %s Tatami, in the mode it had", (palette) => {
    expect(parseTheme(JSON.stringify({ palette, mode: "dark" }))).toEqual({ palette: "tatami", mode: "dark" });
  });

  it.each([
    ["a string", '"indigo"'],
    ["null", "null"],
    ["no palette", '{"mode":"dark"}'],
    ["no mode", '{"palette":"indigo"}'],
    ["an extra key", '{"palette":"indigo","mode":"dark","extra":1}'],
  ])("refuses %s", (_, raw) => {
    expect(() => parseTheme(raw)).toThrow("Saved theme is not a theme");
  });

  it.each([
    ["an unknown palette", '{"palette":"nope","mode":"dark"}'],
    ["an unknown mode", '{"palette":"indigo","mode":"nope"}'],
  ])("names %s", (_, raw) => {
    expect(() => parseTheme(raw)).toThrow("unknown palette or mode");
  });
});

describe("the theme at load", () => {
  const loaded = async () => renderHook((await import("./theme.tsx")).useTheme).result.current;

  it("restores what the device saved", async () => {
    saved.set("ibbun.theme", '{"palette":"indigo","mode":"dark"}');
    expect(await loaded()).toEqual({ palette: "indigo", mode: "dark" });
  });

  it("starts from the default when nothing is saved or the save is unreadable", async () => {
    expect(await loaded()).toEqual({ palette: "tatami", mode: "system" });
    vi.resetModules();
    saved.set("ibbun.theme", "{nope");
    expect(await loaded()).toEqual({ palette: "tatami", mode: "system" });
  });
});
