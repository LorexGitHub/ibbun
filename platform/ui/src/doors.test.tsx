// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SHUT_MS, usePassage } from "./doors.tsx";

const calm = (reduced: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("reduced-motion") }));

beforeEach(() => {
  vi.useFakeTimers();
  calm(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const walk = (at: string, room?: string) => {
  const { result, rerender } = renderHook(({ at, room }: { at: string; room?: string }) => usePassage(at, room), { initialProps: { at, room } });
  return { now: () => result.current, go: (at: string, room?: string) => rerender({ at, room }), wait: (ms: number) => act(() => void vi.advanceTimersByTime(ms)) };
};

describe("usePassage", () => {
  it("keeps the old place until the doors have shut, then shows the new one and opens them", () => {
    const { now, go, wait } = walk("/", "today");
    expect(now()).toEqual({ shown: "/", shut: false });
    go("/browse", "cards");
    expect(now()).toEqual({ shown: "/", shut: true });
    wait(SHUT_MS - 1);
    expect(now()).toEqual({ shown: "/", shut: true });
    wait(1);
    expect(now()).toEqual({ shown: "/browse", shut: false });
  });

  it("goes on at once inside one place, and to or from a screen that is no place", () => {
    const { now, go } = walk("/browse", "cards");
    go("/browse/items/1", "cards");
    expect(now()).toEqual({ shown: "/browse/items/1", shut: false });
    go("/settings");
    expect(now()).toEqual({ shown: "/settings", shut: false });
    go("/", "today");
    expect(now()).toEqual({ shown: "/", shut: false });
  });

  it("opens on the last place asked for while the doors were shutting", () => {
    const { now, go, wait } = walk("/", "today");
    go("/browse", "cards");
    wait(SHUT_MS / 2);
    go("/reading", "read");
    expect(now()).toEqual({ shown: "/", shut: true });
    wait(SHUT_MS / 2);
    expect(now()).toEqual({ shown: "/reading", shut: false });
  });

  it("can count a screen as a place only on the way out of it, so nothing shuts on the way in", () => {
    const { result, rerender } = renderHook(({ at, room, from }: { at: string; room?: string; from?: string }) => usePassage(at, room, from), { initialProps: { at: "/", room: "today" } as { at: string; room?: string; from?: string } });
    rerender({ at: "/login", from: "log in" });
    expect(result.current).toEqual({ shown: "/login", shut: false });
    rerender({ at: "/reading", room: "read" });
    expect(result.current).toEqual({ shown: "/login", shut: true });
    act(() => void vi.advanceTimersByTime(SHUT_MS));
    expect(result.current).toEqual({ shown: "/reading", shut: false });
  });

  it("uses no doors under reduced motion", () => {
    calm(true);
    const { now, go } = walk("/", "today");
    go("/browse", "cards");
    expect(now()).toEqual({ shown: "/browse", shut: false });
  });
});
