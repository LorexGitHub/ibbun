// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAVE_MS } from "./leaving.ts";
import { routes } from "./web.tsx";

const [queue, spotChecks] = routes.map((route) => route.component);
const entry = (n: number) => ({
  id: `${n}1111111-1111-4111-8111-111111111111`, reason: "escalated", lane: "reviewer", recordId: null, importRunId: null, generationRunId: null, generationRequestId: `${n}2222222-2222-4222-8222-222222222222`, detail: null, resolved: false, at: "2026-11-06T10:00:00Z",
});
const sample = (n: number) => ({
  id: `${n}1111111-1111-4111-8111-111111111111`, kind: "example", reason: "random", status: "pending", note: null, record: { table: "example", id: entry(n).id }, model: null, rubricVersion: null, at: "2026-11-07T10:00:00Z", versions: [{ id: entry(n).id, version: 3 }], text: `文${n}`,
});

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("an entry the supervisor has dealt with", () => {
  it("slides out of the queue before the list without it is shown", async () => {
    let entries = [entry(1), entry(2)];
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/resolve")) entries = [entry(2)];
      return url.includes("/queue") ? Response.json({ reasons: ["escalated"], entries }) : new Response("", { status: 500 });
    });
    const Queue = queue!;
    render(<Queue />);
    await settle();
    fireEvent.click(screen.getAllByRole("button", { name: "Resolve" })[0]!);
    await settle(LEAVE_MS - 1);
    expect(screen.getAllByRole("listitem").map((row) => row.hasAttribute("data-leaving"))).toEqual([true, false]);
    await settle(1);
    expect(screen.getAllByRole("listitem").map((row) => row.hasAttribute("data-leaving"))).toEqual([false]);
    expect(screen.getByText(/22222222-2222-4222-8222-222222222222/).textContent).toContain(entry(2).generationRequestId);
  });

  it("comes back with the reason when the verdict is refused", async () => {
    vi.stubGlobal("fetch", async (url: string) => (url.endsWith("/verdict") ? Response.json({ message: "example x changed" }, { status: 409 }) : Response.json({ kinds: [], samples: [sample(1)] })));
    const SpotChecks = spotChecks!;
    render(<SpotChecks />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await settle(LEAVE_MS - 1);
    expect(screen.getByRole("listitem").hasAttribute("data-leaving")).toBe(true);
    await settle(1);
    expect(screen.getByRole("alert").textContent).toBe("example x changed");
    expect(screen.getByRole("listitem").hasAttribute("data-leaving")).toBe(false);
  });

  it("comes back when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/resolve")) throw new Error("offline");
      return url.includes("/queue") ? Response.json({ reasons: [], entries: [entry(1)] }) : new Response("", { status: 500 });
    });
    const Queue = queue!;
    render(<Queue />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Resolve" }));
    await settle(LEAVE_MS);
    expect(screen.getByRole("listitem").hasAttribute("data-leaving")).toBe(false);
    expect(screen.getByText("ibbun did not answer. Reload the page to see what was saved.").getAttribute("role")).toBe("alert");
  });
});
