// why: @vitest-environment happy-dom renders React
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { NavEntry } from "@ibbun/slice";
import { useEffect } from "react";
import { Link, MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { createAhead } from "./ahead.ts";
import { openingReads } from "./opening-reads.ts";
import type { Who } from "./places.ts";
import type { Shell } from "./slices.ts";

const learner: Who = { state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } };
const entry = (path: string, label: string): NavEntry => ({ path, label, place: "study", blurb: label, glyph: "字" });

const send = vi.fn(async (_input: RequestInfo | URL) => new Response("{}"));
const ahead = createAhead(send, "https://ibbun.example");

const Reading = ({ path }: { path: string }) => {
  useEffect(() => void ahead.fetch(path), [path]);
  return <Link to="/browse/items/7">open a card</Link>;
};

const shell: Shell = {
  nav: [entry("/", "Today"), entry("/browse", "Cards")],
  routes: [
    { path: "/browse", component: () => <Reading path="/api/cards?level=N3" />, reads: ({ search }) => [`/api/cards${search}`] },
    { path: "/browse/items/:id", component: () => <Reading path="/api/items/7" />, reads: ({ params }) => [`/api/items/${params.id}`] },
    { path: "/settings", component: () => null },
  ],
  widgets: [
    { slot: "home", component: () => <Link to="/browse?level=N3">go to cards</Link>, reads: () => ["/api/due"] },
    { slot: "home-beside", component: () => null, reads: () => ["/api/today"] },
    { slot: "home", component: () => null },
    { slot: "welcome", component: () => null, reads: () => ["/api/never"] },
  ],
};

describe("openingReads", () => {
  it.each([
    ["/", "", ["/api/due", "/api/today"]],
    ["/browse", "?level=N3", ["/api/cards?level=N3"]],
    ["/browse/items/9", "", ["/api/items/9"]],
    ["/settings", "", []],
    ["/nowhere", "", []],
  ])("names the reads of %s%s", (pathname, search, reads) => {
    expect(openingReads(shell, { pathname, search })).toEqual(reads);
  });
});

describe("going from one place to another", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    send.mockClear();
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const open = (who: Who, at: string) =>
    render(
      <MemoryRouter initialEntries={[at]}>
        <App shell={shell} initialWho={who} readAhead={ahead.start} />
      </MemoryRouter>,
    );
  const sent = () => send.mock.calls.map(([path]) => path);
  const shutDoors = () => act(() => vi.advanceTimersByTimeAsync(300));

  it("reads for the next screen at the click, and the screen does not read again", async () => {
    open(learner, "/");
    expect(sent()).toEqual([]);
    fireEvent.click(screen.getByText("go to cards"));
    expect(screen.queryByText("open a card")).toBeNull();
    expect(sent()).toEqual(["/api/cards?level=N3"]);
    await shutDoors();
    expect(screen.getByText("open a card")).toBeTruthy();
    expect(sent()).toEqual(["/api/cards?level=N3"]);
  });

  it("leaves the reads to the screen when there are no doors", () => {
    open(learner, "/browse");
    fireEvent.click(screen.getByText("open a card"));
    expect(sent()).toEqual(["/api/cards?level=N3", "/api/items/7"]);
  });
});
