// why: these tests render React and need a DOM, @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BatchTextScreen, EpisodesScreen, PassageScreen } from "../web/screens.tsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WORD = "00000000-0000-7000-8000-00000000000a";
const PASSAGE = "00000000-0000-7000-8000-000000000064";
const view = {
  batchTextId: null,
  confidence: null,
  marks: [],
  passageId: PASSAGE,
  title: "朝ごはん",
  episode: null,
  credits: [],
  sentences: [{ id: "00000000-0000-7000-8000-000000000002", runs: [{ text: "食べる", reading: null, wordId: WORD, grammar: null }] }],
};

const stub = (routes: Record<string, { status?: number; body: unknown }>) => {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const r = routes[url] ?? { status: 404, body: {} };
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
  });
  return calls;
};

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

const at = (path: string, route: string, element: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe("reading screens", () => {
  it("loads the episode lists", async () => {
    stub({ "/api/reading/episodes": { body: { unread: [], levels: [] } } });
    at("/reading", "/reading", <EpisodesScreen />);
    expect(screen.getByRole("status").textContent).toBe("Loading…");
    await waitFor(() => expect(screen.getByText(/No stories yet/)).toBeTruthy());
  });

  it("loads one level's episodes when the Level filter names a level", async () => {
    history.replaceState(null, "", "/reading?level=n4");
    const calls = stub({ "/api/reading/episodes?level=N4": { body: { unread: [], levels: [] } } });
    at("/reading", "/reading", <EpisodesScreen />);
    await waitFor(() => expect(screen.getByText(/No stories yet/)).toBeTruthy());
    expect(calls.map((c) => c.url)).toEqual(["/api/reading/episodes?level=N4"]);
    history.replaceState(null, "", "/");
  });

  it("says so when the episodes cannot load, and loads them again on Try again", async () => {
    const calls = stub({});
    at("/reading", "/reading", <EpisodesScreen />);
    expect((await screen.findByRole("alert")).textContent).toContain("This did not load");
    calls.length = 0;
    stub({ "/api/reading/episodes": { body: { unread: [], levels: [] } } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText(/No stories yet/)).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opens a Batch Text and logs a lookup when a Word is tapped", async () => {
    const calls = stub({
      "/api/reading/batch-texts/t1": { body: view },
      "/api/reading/lookups": { body: { kind: "word", label: "食べる", reading: "たべる", meanings: ["to eat"], level: "N5" } },
    });
    at("/reading/texts/t1", "/reading/texts/:id", <BatchTextScreen />);
    fireEvent.focus(await screen.findByRole("button", { name: /食べる/ }));
    await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("to eat"));
    const lookup = calls.find((c) => c.url === "/api/reading/lookups");
    expect(lookup?.init?.method).toBe("POST");
    expect(JSON.parse(lookup?.init?.body as string)).toEqual({ kind: "word", targetId: WORD, passageId: PASSAGE });
  });

  it("saves a Comprehension Mark through the Batch Text's marks route", async () => {
    const POINT = "00000000-0000-7000-8000-00000000000c";
    const calls = stub({
      "/api/reading/batch-texts/t1": {
        body: { ...view, batchTextId: PASSAGE, sentences: [{ ...view.sentences[0], runs: [{ text: "を", reading: null, wordId: null, grammar: { id: POINT, kind: "batch", occurrence: 0 } }] }] },
      },
      "/api/reading/lookups": { body: { kind: "grammar_point", id: POINT, pattern: "〜を", meaning: "marks the object", formation: [], met: true } },
      "/api/reading/batch-texts/t1/marks": { body: { grammarPointId: POINT, occurrence: 0, mark: "not_understood" } },
    });
    at("/reading/texts/t1", "/reading/texts/:id", <BatchTextScreen />);
    fireEvent.focus(await screen.findByRole("button", { name: "を" }));
    fireEvent.click(await screen.findByRole("button", { name: "Not understood" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "を" }).getAttribute("data-mark")).toBe("not_understood"));
    const saved = calls.find((c) => c.url === "/api/reading/batch-texts/t1/marks");
    expect(saved?.init?.method).toBe("POST");
    expect(JSON.parse(saved?.init?.body as string)).toEqual({ grammarPointId: POINT, occurrence: 0, mark: "not_understood" });
  });

  it("marks the Batch Text read when its ending is reached, and offers the next Unread text", async () => {
    const calls = stub({
      "/api/reading/batch-texts/t1": { body: view },
      "/api/reading/batch-texts/t1/read": { body: { next: "00000000-0000-7000-8000-0000000000a2" } },
    });
    at("/reading/texts/t1", "/reading/texts/:id", <BatchTextScreen />);
    fireEvent.click(await screen.findByRole("link", { name: "Next Unread →" }));
    expect(calls.find((c) => c.url === "/api/reading/batch-texts/t1/read")?.init?.method).toBe("POST");
    await waitFor(() => expect(calls.map((c) => c.url)).toContain("/api/reading/batch-texts/00000000-0000-7000-8000-0000000000a2"));
  });

  it("goes back to Today from the ending, with no Next Unread when no text is Unread", async () => {
    const calls = stub({ "/api/reading/batch-texts/t1": { body: view }, "/api/reading/batch-texts/t1/read": { body: { next: null } } });
    at("/reading/texts/t1", "/reading/texts/:id", <BatchTextScreen />);
    await waitFor(() => expect(calls.map((c) => c.url)).toContain("/api/reading/batch-texts/t1/read"));
    expect(screen.queryByRole("link", { name: /Next Unread/ })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Back to Today" }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/"));
  });

  it("stays on the text and says so when it could not be marked read", async () => {
    stub({ "/api/reading/batch-texts/t1": { body: view } });
    at("/reading/texts/t1", "/reading/texts/:id", <BatchTextScreen />);
    expect((await screen.findByRole("alert")).textContent).toContain("could not be saved");
    expect(screen.getByRole("heading", { name: "朝ごはん" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Next Unread/ })).toBeNull();
  });

  it("opens a Reading Passage, and its ending goes back to the library", async () => {
    stub({ "/api/reading/passages/p1": { body: view } });
    at("/reading/passages/p1", "/reading/passages/:id", <PassageScreen />);
    expect(await screen.findByRole("heading", { name: "朝ごはん" })).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Back to Reading" }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/reading"));
  });
});
