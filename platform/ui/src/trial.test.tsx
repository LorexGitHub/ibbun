// @vitest-environment happy-dom the hook reads a React context
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TrialContext, useTrial } from "./index.ts";

describe("useTrial", () => {
  it("is off, and cannot start, on a page without one", async () => {
    const { result } = renderHook(useTrial);
    expect(result.current.active).toBe(false);
    await expect(result.current.start()).rejects.toThrow("This page has no trial.");
  });

  it("gives the trial the page provides", () => {
    const trial = { active: true, start: async () => {} };
    const { result } = renderHook(useTrial, { wrapper: ({ children }) => <TrialContext.Provider value={trial}>{children}</TrialContext.Provider> });
    expect(result.current).toBe(trial);
  });
});
