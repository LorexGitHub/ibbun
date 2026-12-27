// why: @vitest-environment happy-dom renders React
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SessionTitle, useHome, useLeaveBy, WidgetSlot } from "@ibbun/ui";
import type { NavEntry } from "@ibbun/slice";
import { useLayoutEffect, useState } from "react";
import { MemoryRouter, useLocation, useParams } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import type { Who } from "./places.ts";
import type { Shell } from "./slices.ts";

const learner: Who = { state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } };

beforeAll(() => void Reflect.deleteProperty(Element.prototype, "animate"));
beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const entry = (path: string, label: string, over: Partial<NavEntry> = {}): NavEntry => ({ path, label, place: "study", blurb: label, glyph: "字", look: "karuta", ...over });

const Learn = () => {
  const { begin, resting } = useHome();
  const [now, setNow] = useState(false);
  useLayoutEffect(() => (now ? begin("/learn/batch") : undefined), [now, begin]);
  return (
    <>
      <button onClick={() => setNow(true)}>now</button>
      {now && (
        <SessionTitle>
          <h1>New card</h1>
        </SessionTitle>
      )}
      <p>{resting ? "at rest" : "not Today"}</p>
      <button onClick={() => begin("/learn/batch")}>start</button>
      <button onClick={() => begin("/learn")}>stop</button>
    </>
  );
};

const Text = () => {
  const { id } = useParams();
  useLeaveBy(id === "7" ? { to: "/reading", label: "All stories" } : null);
  return (
    <SessionTitle>
      <h1>story {id}</h1>
    </SessionTitle>
  );
};

const Item = () => <WidgetSlot name="item-texts" />;
const Met = () => <p>met {useParams().id}</p>;
const Where = () => <output aria-label="where">{useLocation().pathname}</output>;

const shell: Shell = {
  nav: [
    entry("/", "Today", { place: "home" }),
    entry("/learn", "Learn", { session: ["/learn/batch"] }),
    entry("/reading", "Reading", { place: "practice", session: ["/reading/texts/:id"] }),
    entry("/browse", "Cards", { place: "library" }),
  ],
  routes: [
    { path: "/learn", component: Learn },
    { path: "/reading", component: () => null },
    { path: "/reading/texts/:id", component: Text },
    { path: "/browse/items/:id", component: Item },
    { path: "/login", component: () => null },
  ],
  widgets: [{ slot: "item-texts", component: Met }],
};

const open = (path: string, who: Who = learner) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App shell={shell} initialWho={who} />
      <Where />
    </MemoryRouter>,
  );
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const rail = () => screen.queryByRole("navigation", { name: "Main" });
const where = () => screen.getByLabelText("where").textContent;

describe("a place whose session begins on its own page", () => {
  it("keeps the rail until the session begins, and gives it back when it goes back to the place", async () => {
    open("/learn");
    expect(rail()).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Done" })).toBeNull();
    await press("start");
    expect(rail()).toBeNull();
    expect(screen.getByRole("link", { name: "Done" }).getAttribute("href")).toBe("/");
    expect(screen.getByText("not Today")).toBeTruthy();
    await press("stop");
    expect(rail()).toBeTruthy();
    expect(where()).toBe("/learn");
  });

  it("puts the title in the bar even when the screen and its session begin together", async () => {
    open("/learn");
    await press("now");
    expect(screen.getByRole("heading", { level: 1, name: "New card" }).closest(".session-name")).toBeTruthy();
  });

  it("still asks a visitor to log in first", () => {
    open("/learn", { state: "out" });
    expect(where()).toBe("/login");
    cleanup();
    open("/reading", { state: "out" });
    expect(where()).toBe("/login");
  });
});

describe("the bar of a session", () => {
  it("shows the title a screen gives it, and its own way out, also on Escape", async () => {
    open("/reading/texts/7");
    expect(screen.getByRole("heading", { level: 1, name: "story 7" }).closest(".session-name")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Done" })).toBeNull();
    expect(screen.getByRole("link", { name: "All stories" }).getAttribute("href")).toBe("/reading");
    await act(async () => void fireEvent.keyDown(document.body, { key: "Escape" }));
    expect(where()).toBe("/reading");
  });

  it("goes back to Done where a screen names no way out", () => {
    open("/reading/texts/8");
    expect(screen.getByRole("link", { name: "Done" }).getAttribute("href")).toBe("/");
  });
});

describe("a slot inside a slice's page", () => {
  it("shows what other slices put there, on the page's own address", () => {
    open("/browse/items/42");
    expect(screen.getByText("met 42")).toBeTruthy();
  });
});
