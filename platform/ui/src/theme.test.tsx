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
    expect(parseTheme('{"palette":"matcha","mode":"dark"}')).toEqual({ palette: "matcha", mode: "dark" });
  });

  it.each([
    ["a string", '"matcha"'],
    ["null", "null"],
    ["no palette", '{"mode":"dark"}'],
    ["no mode", '{"palette":"matcha"}'],
    ["an extra key", '{"palette":"matcha","mode":"dark","extra":1}'],
  ])("refuses %s", (_, raw) => {
    expect(() => parseTheme(raw)).toThrow("Saved theme is not a theme");
  });

  it.each([
    ["an unknown palette", '{"palette":"nope","mode":"dark"}'],
    ["an unknown mode", '{"palette":"matcha","mode":"nope"}'],
  ])("names %s", (_, raw) => {
    expect(() => parseTheme(raw)).toThrow("unknown palette or mode");
  });
});

describe("the theme at load", () => {
  const loaded = async () => renderHook((await import("./theme.tsx")).useTheme).result.current;

  it("restores what the device saved", async () => {
    saved.set("ibbun.theme", '{"palette":"matcha","mode":"dark"}');
    expect(await loaded()).toEqual({ palette: "matcha", mode: "dark" });
  });

  it("starts from the default when nothing is saved or the save is unreadable", async () => {
    expect(await loaded()).toEqual({ palette: "ai", mode: "system" });
    vi.resetModules();
    saved.set("ibbun.theme", "{nope");
    expect(await loaded()).toEqual({ palette: "ai", mode: "system" });
  });
});
