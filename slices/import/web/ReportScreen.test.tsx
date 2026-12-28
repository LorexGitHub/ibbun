import "./dom-globals.ts";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RunReport } from "../contract.ts";
import { routes } from "./index.ts";
import { ReportScreen, RunList } from "./ReportScreen.tsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const run = (over: Partial<RunReport> = {}): RunReport => ({
  id: "6b0d2c1e-3f4a-4b5c-8d6e-7f8091a2b3c4",
  dataset: "jmdict",
  upstreamVersion: "3.6.2",
  status: "applied",
  appliedAt: "2026-11-02T12:00:00.000Z",
  counts: { added: 12, retired: 3, orphanedOverrides: 1 },
  diff: { added: 12, changed: 4, gone: 3 },
  queuePath: "/admin/content-approval?importRun=6b0d2c1e-3f4a-4b5c-8d6e-7f8091a2b3c4",
  ...over,
});

const NOW = new Date(2026, 11, 27, 12);
const cells = () => screen.getAllByRole("cell").map((cell) => cell.textContent);

describe("RunList", () => {
  it("shows a run's dataset, version, result, what it changed, its diff, and a link into the Content Approval queue filtered to the run", () => {
    render(<RunList runs={[run()]} now={NOW} />);
    expect(screen.getByRole("rowheader").textContent).toBe("JMdict3.6.2");
    expect(cells()).toEqual(["Done", "2 November 2026", expect.any(String)]);
    expect(screen.getByText("Added 12, retired 3, overrides orphaned 1")).toBeTruthy();
    expect(screen.getByText("Against the previous snapshot: 12 keys added, 4 changed, 3 gone.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Content Approval queue/ }).getAttribute("href")).toBe("/admin/content-approval?importRun=6b0d2c1e-3f4a-4b5c-8d6e-7f8091a2b3c4");
  });

  it("says plainly that the circuit breaker is holding a run that was not applied", () => {
    render(<RunList runs={[run({ status: "breaker tripped", appliedAt: null, diff: null })]} now={NOW} />);
    expect(cells().slice(0, 2)).toEqual(["Held by the circuit breaker", "Not applied"]);
    expect(screen.getByRole("row", { name: /JMdict/ }).hasAttribute("data-held")).toBe(true);
    expect(screen.queryByText(/keys added/)).toBeNull();
  });

  it("names a run that is not finished, a status and a dataset it does not know, and a run that changed nothing", () => {
    render(<RunList runs={[run({ status: "applying", dataset: "kanjidic", counts: { added: 0 } }), run({ id: "7b0d2c1e-3f4a-4b5c-8d6e-7f8091a2b3c4", status: "odd", dataset: "new-list", counts: { added: 0 } })]} now={NOW} />);
    expect(screen.getAllByRole("rowheader").map((head) => head.textContent)).toEqual(["KANJIDIC23.6.2", "new-list3.6.2"]);
    expect(cells()[0]).toBe("Not finished");
    expect(cells()[3]).toBe("odd");
    expect(cells()[2]).toContain("Not known until it finishes");
    expect(cells()[5]).toContain("Nothing changed");
    expect(document.querySelector("[data-held]")).toBeNull();
  });

  it.each([
    [new Date(2026, 11, 27, 3, 5), "Today, 03:05"],
    [new Date(2026, 11, 26, 23, 59), "Yesterday, 23:59"],
    [new Date(2026, 11, 25, 23, 59), "25 December 2026"],
  ])("says when a run went live: %s", (at, said) => {
    render(<RunList runs={[run({ appliedAt: at.toISOString() })]} now={NOW} />);
    expect(cells()[1]).toBe(said);
  });

  it("says there is no run yet", () => {
    render(<RunList runs={[]} now={NOW} />);
    expect(screen.getByText(/No Import Run yet/)).toBeTruthy();
  });
});

describe("ReportScreen", () => {
  it("is a screen on the karuta table", () => {
    expect(routes).toEqual([{ path: "/admin/import", component: ReportScreen, look: "karuta" }]);
  });

  it("loads the runs from the API", async () => {
    vi.stubGlobal("fetch", async (url: string) => (url === "/api/import/runs" ? Response.json({ runs: [run()] }) : new Response("", { status: 404 })));
    render(<ReportScreen />);
    expect(screen.getByText("Loading…")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("rowheader").textContent).toBe("JMdict3.6.2"));
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("tells a visitor without a session to log in, and a Learner that it is for the supervisor", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 401 }));
    render(<ReportScreen />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Log in as the supervisor to see Import Runs."));
    cleanup();
    vi.stubGlobal("fetch", async () => new Response("", { status: 403 }));
    render(<ReportScreen />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Import Runs are for the supervisor."));
  });
});
