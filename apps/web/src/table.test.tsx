// why: @vitest-environment happy-dom renders React
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useHome } from "@ibbun/ui";
import type { NavEntry } from "@ibbun/slice";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import type { Who } from "./places.ts";
import type { Shell } from "./slices.ts";
import { leftFrom, roomAt } from "./table.tsx";

const learner: Who = { state: "in", learner: { learnerId: "l", email: "l@x.test", role: "learner" } };

beforeAll(() => void Reflect.deleteProperty(Element.prototype, "animate"));
beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const entry = (path: string, label: string, over: Partial<NavEntry> = {}): NavEntry => ({ path, label, place: "study", blurb: label, glyph: "字", ...over });

const Game = () => {
  const { begin, waiting, beside, resting } = useHome();
  return (
    <>
      <p>{resting ? "at rest" : "playing"}</p>
      <button onClick={() => waiting({ "/": 3 })}>three</button>
      <button onClick={() => waiting({ "/": 1, "/reading": 2 })}>one</button>
      <button onClick={() => begin("/reviews")}>take</button>
      {beside}
    </>
  );
};
const Where = () => <p>at {useLocation().pathname}</p>;

const shell: Shell = {
  nav: [
    entry("/", "Today", { place: "home" }),
    entry("/reviews", "Reviews", { session: true, look: "karuta" }),
    entry("/learn", "Learn", { session: true }),
    entry("/reading", "Reading", { place: "practice", look: "karuta", session: ["/reading/texts/:id"] }),
    entry("/browse", "Library", { place: "library" }),
    entry("/placement", "Placement", { look: "karuta" }),
    entry("/cram", "Cram", { look: "karuta", session: ["/cram/practice"] }),
  ],
  routes: [
    ...["/reading", "/reading/texts/:id", "/browse", "/placement", "/cram", "/cram/practice"].map((path) => ({ path, component: Where })),
    { path: "/level/:level", component: Where, look: "karuta" },
  ],
  widgets: [
    { slot: "home", component: Game },
    { slot: "home-beside", component: () => <p>next up</p> },
  ],
};
const open = (path = "/", who: Who = learner, nav = shell.nav) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App shell={{ ...shell, nav }} initialWho={who} />
    </MemoryRouter>,
  );
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const rail = () => screen.queryByRole("navigation", { name: "Main" });
const title = () => screen.getByRole("heading", { level: 1 }).textContent;

describe("Today as the karuta table", () => {
  it("stands at rest in the karuta frame, with the four places and no sea", () => {
    const { container } = open();
    expect(screen.getByText("at rest")).toBeTruthy();
    expect(screen.getByText("next up")).toBeTruthy();
    expect(title()).toBe("Today");
    expect(container.querySelector(".karuta")).toBeTruthy();
    expect(container.querySelector(".tide-sea, .dock")).toBeNull();
    const places = within(rail()!).getAllByRole("link").map((a) => [a.getAttribute("href"), a.getAttribute("aria-label"), a.getAttribute("aria-current")]);
    expect(places).toEqual([["/", "Today", "page"], ["/learn", "Learn", null], ["/reading", "Read", null], ["/browse", "Cards", null]]);
    expect(screen.getByRole("button", { name: "Account: l@x.test" })).toBeTruthy();
  });

  it("leaves a place out when no slice has it", () => {
    open("/", learner, shell.nav.filter((n) => n.path !== "/reading"));
    expect(within(rail()!).queryByRole("link", { name: "Read" })).toBeNull();
  });

  it("puts the counts a slice reports in the title and on the rail, and keeps the others", async () => {
    open();
    await press("three");
    expect(title()).toBe("3 due");
    await press("one");
    expect(title()).toBe("1 due");
    expect(within(rail()!).getByRole("link", { name: "Read, 2 waiting" })).toBeTruthy();
    expect(within(rail()!).getByRole("link", { name: "Today, 1 waiting" })).toBeTruthy();
  });

  it("becomes the session once it begins, and is at rest again after Done", async () => {
    open();
    await press("take");
    expect(screen.getByText("playing")).toBeTruthy();
    expect(screen.queryByText("next up")).toBeNull();
    expect(rail()).toBeNull();
    expect(screen.getByText("Reviews")).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByRole("link", { name: /^Done/ })));
    expect(screen.getByText("at rest")).toBeTruthy();
    expect(rail()).toBeTruthy();
  });

  it("goes to a karuta place without loading the page again, keeping the frame, the rail and its counts", async () => {
    const { container } = open();
    await press("one");
    await act(async () => void fireEvent.click(within(rail()!).getByRole("link", { name: "Read, 2 waiting" })));
    expect(screen.getByText("at rest")).toBeTruthy();
    expect(container.querySelector(".doors[data-shut]")).toBeTruthy();
    expect(await screen.findByText("at /reading")).toBeTruthy();
    expect(container.querySelector(".doors[data-shut]")).toBeNull();
    expect(container.querySelector(".karuta")).toBeTruthy();
    expect(within(rail()!).getAllByRole("link").map((a) => a.getAttribute("aria-current"))).toEqual([null, null, "page", null]);
    expect(within(rail()!).getByRole("link", { name: "Read, 2 waiting" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Levels" })).toBeNull();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("takes the rail away on the screens a place names as its session, and gives the way out", () => {
    const { container } = open("/reading/texts/7");
    expect(screen.getByText("at /reading/texts/7")).toBeTruthy();
    expect(container.querySelector(".karuta")).toBeTruthy();
    expect(rail()).toBeNull();
    expect(screen.getByRole("link", { name: /^Done/ })).toBeTruthy();
  });

  it("stands without the rail for a visitor on a karuta place", () => {
    const { container } = open("/browse", { state: "out" }, [entry("/browse", "Library", { place: "library", look: "karuta" })]);
    expect(container.querySelector(".karuta")).toBeTruthy();
    expect(rail()).toBeNull();
  });

  it.each(["/placement", "/level/n4"])("keeps the karuta frame and Cards on the rail at %s, which is reached from Cards", (path) => {
    const { container } = open(path);
    expect(screen.getByText(`at ${path}`)).toBeTruthy();
    expect(container.querySelector(".karuta")).toBeTruthy();
    expect(within(rail()!).getAllByRole("link").map((a) => a.getAttribute("aria-current"))).toEqual([null, null, null, "page"]);
  });

  it("goes from Cards to Placement without the doors, and shuts them on the way to Read", async () => {
    const { container } = open("/placement");
    const goTo = (name: string) => act(async () => void fireEvent.click(within(rail()!).getByRole("link", { name })));
    await goTo("Cards");
    expect(screen.getByText("at /browse")).toBeTruthy();
    expect(container.querySelector(".doors[data-shut]")).toBeNull();
    cleanup();
    const again = open("/placement").container;
    await goTo("Read");
    expect(again.querySelector(".doors[data-shut]")).toBeTruthy();
  });

  it("leaves the level to Placement, which has its own buttons for it", () => {
    history.replaceState(null, "", "/placement?level=n4");
    open("/placement?level=n4");
    expect(screen.queryByRole("navigation", { name: "Level filter" })).toBeNull();
    history.replaceState(null, "", "/");
  });

  it("goes to a place that has not moved yet in the old frame", async () => {
    const { container } = open();
    await act(async () => void fireEvent.click(within(rail()!).getByRole("link", { name: "Cards" })));
    expect(await screen.findByText("at /browse")).toBeTruthy();
    expect(container.querySelector(".tide-sea")).toBeTruthy();
    expect(container.querySelector(".karuta")).toBeNull();
  });

  it("keeps Cards on the rail at Cram, which is reached from Cards, and goes between them without the doors", async () => {
    const { container } = open("/cram");
    expect(container.querySelector(".karuta")).toBeTruthy();
    expect(within(rail()!).getAllByRole("link").map((a) => a.getAttribute("aria-current"))).toEqual([null, null, null, "page"]);
    await act(async () => void fireEvent.click(within(rail()!).getByRole("link", { name: "Cards" })));
    expect(screen.getByText("at /browse")).toBeTruthy();
    expect(container.querySelector(".doors[data-shut]")).toBeNull();
    cleanup();
    open("/cram/practice");
    expect(rail()).toBeNull();
    expect(screen.getByRole("link", { name: /^Done/ })).toBeTruthy();
  });

  it("leaves the level to Cram, which has its own buttons for it", () => {
    history.replaceState(null, "", "/cram?level=n4");
    open("/cram?level=n4");
    expect(screen.queryByRole("navigation", { name: "Level filter" })).toBeNull();
    history.replaceState(null, "", "/");
  });

  it("sends an unknown address to Today", () => {
    open("/nowhere");
    expect(screen.getByText("at rest")).toBeTruthy();
  });

  it("paints no frame while it is not known who is there, and the table without a rail for a visitor", () => {
    const { container, unmount } = open("/", { state: "loading" });
    expect(container.querySelector(".karuta, .tide-sea")).toBeNull();
    unmount();
    const visitor = open("/", { state: "out" }).container;
    expect([".karuta", ".tide-sea", ".rail"].map((part) => Boolean(visitor.querySelector(part)))).toEqual([true, false, false]);
    expect(screen.queryByText("at rest")).toBeNull();
  });
});

describe("the doors' rooms", () => {
  it("counts the login screen as a place only on the way out", () => {
    expect([roomAt("/login"), leftFrom("/login")]).toEqual([undefined, "Log in"]);
    expect([roomAt("/browse"), leftFrom("/browse")]).toEqual(["Cards", "Cards"]);
    expect(leftFrom("/signup")).toBeUndefined();
  });
});
