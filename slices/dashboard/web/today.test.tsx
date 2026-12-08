// @vitest-environment happy-dom
import { cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { onGoTo, Screen } from "@ibbun/ui";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Today } from "../contract.ts";
import slice from "../register.ts";
import { MasteryByLevel, TodayHero, TodayWidget, useRollUp } from "./today.tsx";

vi.mock("@ibbun/ui", async (original) => {
  const ui = await original<typeof import("@ibbun/ui")>();
  return { ...ui, Screen: vi.fn(ui.Screen) };
});

/** The water the last render asked of the sea. */
const water = () => vi.mocked(Screen).mock.lastCall![0].water;

// happy-dom claims every CSS feature but can't run NumberFlow's element, so the count would stay at the 0 it rolls up
// from. These tests run as a Learner who asked for reduced motion: the count is the real number from the start.
beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduced-motion"), media: query, addEventListener() {}, removeEventListener() {} }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const NOW = new Date("2026-03-10T18:00:00Z");

const today: Today = {
  due: 18,
  nextDue: null,
  unread: { next: null, more: 0 },
  streakDays: 42,
  levels: [
    { level: "N5", known: 92, total: 100 },
    { level: "N4", known: 41, total: 100 },
    { level: "N3", known: 6, total: 100 },
    { level: "N2", known: 0, total: 100 },
    { level: "N1", known: 0, total: 100 },
  ],
  batchSize: 5,
};

/** A figure's text without the stylesheet NumberFlow puts inside it. */
const figText = (fig: Element | undefined) => {
  const copy = fig?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll("style").forEach((s) => s.remove());
  return copy?.textContent;
};

const answer = (status: number, body?: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

describe("TodayHero's sea", () => {
  it("rises with the Reviews due on a gauge of 0 to 30, and rests at low tide when none is due", () => {
    render(<TodayHero today={{ ...today, due: 15 }} hour={9} />, { wrapper: MemoryRouter });
    expect(water()).toMatchObject({ at: 0.5 });
    cleanup();
    render(<TodayHero today={{ ...today, due: 0 }} hour={9} />, { wrapper: MemoryRouter });
    expect(water()).toMatchObject({ at: 0 });
  });

  it("stops rising above 30 while the number shows the real count", () => {
    render(<TodayHero today={{ ...today, due: 47 }} hour={9} />, { wrapper: MemoryRouter });
    expect(water()).toMatchObject({ at: 1 });
    expect(figText(screen.getByRole("heading", { level: 1 }))).toBe("47 reviews due");
  });

  it("prints the number on the surface and puts the next step in the seabed", () => {
    render(<TodayHero today={today} hour={9} />, { wrapper: MemoryRouter });
    expect(figText(document.querySelector(".tide-dry h1")!)).toBe("18 reviews due");
    expect(document.querySelector(".tide-seabed .btn--primary")?.textContent).toContain("Start Reviews");
  });
});

describe("TodayHero", () => {
  const heading = () => figText(screen.getByRole("heading", { level: 1 }));
  const accent = () => document.querySelector(".btn--primary");

  it("greets the Learner, shows the streak and how many Reviews are waiting", () => {
    render(<TodayHero today={today} hour={19} />, { wrapper: MemoryRouter });
    expect(screen.getByText("Good evening · 42 days in a row")).toBeTruthy();
    expect(heading()).toBe("18 reviews due");
    expect(screen.getByText("reviews wait for you.")).toBeTruthy();
  });

  it("leaves Unread Batch Texts out of the number and shows the oldest as a way in, with how many more wait", () => {
    const unread = { next: { id: "t-4", episode: 4, title: "Morning tea" }, more: 2 };
    render(<TodayHero today={{ ...today, due: 0, unread }} hour={9} />, { wrapper: MemoryRouter });
    expect(heading()).toBe("0 reviews due");
    const link = screen.getByRole("link", { name: "Episode 4 waits: Morning tea →" });
    expect(link.getAttribute("href")).toBe("/reading/texts/t-4");
    expect(screen.getByText("+2 more")).toBeTruthy();
  });

  it("counts a single further Unread text as one more", () => {
    render(<TodayHero today={{ ...today, unread: { next: { id: "t-4", episode: 4, title: "Morning tea" }, more: 1 } }} hour={9} />, { wrapper: MemoryRouter });
    expect(screen.getByText("+1 more")).toBeTruthy();
  });

  it("leaves the title out when an Unread text has none", () => {
    render(<TodayHero today={{ ...today, unread: { next: { id: "t-9", episode: 9, title: "" }, more: 0 } }} hour={9} />, { wrapper: MemoryRouter });
    expect(screen.getByRole("link", { name: "Episode 9 waits →" }).getAttribute("href")).toBe("/reading/texts/t-9");
  });

  it("shows no Unread line when no Batch Text waits, and no more-count when only one does", () => {
    render(<TodayHero today={today} hour={9} />, { wrapper: MemoryRouter });
    expect(screen.queryByText(/waits:/)).toBeNull();
    cleanup();
    render(<TodayHero today={{ ...today, unread: { next: { id: "t-1", episode: 1, title: "Tea" }, more: 0 } }} hour={9} />, { wrapper: MemoryRouter });
    expect(screen.getByRole("link", { name: "Episode 1 waits: Tea →" })).toBeTruthy();
    expect(screen.queryByText(/more$/)).toBeNull();
  });

  it("makes Start Reviews the accent button while anything is due, with a Learn batch beside it", () => {
    render(<TodayHero today={today} hour={19} />, { wrapper: MemoryRouter });
    expect(accent()?.textContent).toMatch(/^Start Reviews/);
    expect(accent()?.getAttribute("href")).toBe("/reviews");
    expect(screen.getByRole("link", { name: "Learn 5 new" }).getAttribute("href")).toBe("/learn");
  });

  it("makes Read episode N the accent button when no Review is due but a Batch Text is Unread", () => {
    render(<TodayHero today={{ ...today, due: 0, unread: { next: { id: "t-4", episode: 4, title: "Morning tea" }, more: 0 } }} hour={19} />, { wrapper: MemoryRouter });
    expect(accent()?.textContent).toMatch(/^Read episode 4/);
    expect(accent()?.getAttribute("href")).toBe("/reading/texts/t-4");
    expect(screen.getByRole("link", { name: "Learn 5 new" }).getAttribute("href")).toBe("/learn");
  });

  it("makes the Learn batch the only action once nothing is due or Unread, sized as the Learner set it", () => {
    render(<TodayHero today={{ ...today, batchSize: 8, due: 0 }} hour={19} />, { wrapper: MemoryRouter });
    expect(accent()?.textContent).toMatch(/^Learn 8 new/);
    expect(accent()?.getAttribute("href")).toBe("/learn");
    expect(screen.queryByRole("link", { name: "Start Reviews" })).toBeNull();
    expect(document.querySelectorAll(".tide-seabed .btn")).toHaveLength(1);
  });

  it("shows 0 and when the next Reviews come due, when none is due", () => {
    const nextDue = new Date(NOW.getTime() + 5 * 3_600_000).toISOString();
    render(<TodayHero today={{ ...today, due: 0, nextDue, streakDays: 1 }} hour={8} now={NOW} />, { wrapper: MemoryRouter });
    expect(screen.getByText("Good morning · 1 day in a row")).toBeTruthy();
    expect(heading()).toBe("0 reviews due");
    expect(screen.getByText("No Reviews are due.")).toBeTruthy();
    expect(screen.getByText("Your next Reviews come due in 5 hours.")).toBeTruthy();
  });

  it("says so when nothing is scheduled at all", () => {
    render(<TodayHero today={{ ...today, due: 0, nextDue: null }} hour={8} now={NOW} />, { wrapper: MemoryRouter });
    expect(screen.getByText("No Reviews are due.")).toBeTruthy();
    expect(screen.getByText("Learn a batch and its Reviews will come due here.")).toBeTruthy();
  });

  it("uses the singular for one Review, and drops a zero streak", () => {
    render(<TodayHero today={{ ...today, due: 1, streakDays: 0 }} hour={13} />, { wrapper: MemoryRouter });
    expect(screen.getByText("Good afternoon")).toBeTruthy();
    expect(heading()).toBe("1 review due");
    expect(screen.getByText("review waits for you.")).toBeTruthy();
    expect(screen.queryByText(/come due/)).toBeNull();
  });

  it("opens the command menu from Where to?", () => {
    const open = vi.fn();
    const stop = onGoTo(open);
    render(<TodayHero today={today} hour={9} />, { wrapper: MemoryRouter });
    fireEvent.click(screen.getByRole("button", { name: /Where to\?/ }));
    stop();
    expect(open).toHaveBeenCalledOnce();
  });
});

describe("TodayHero's greeting and actions", () => {
  const caps = () => document.querySelector(".today-sky .caps")!.textContent;
  it("says good afternoon from noon and good evening from six", () => {
    render(<TodayHero today={today} hour={12} />, { wrapper: MemoryRouter });
    expect(caps()).toMatch(/^Good afternoon/);
    cleanup();
    render(<TodayHero today={today} hour={18} />, { wrapper: MemoryRouter });
    expect(caps()).toMatch(/^Good evening/);
  });

  it("draws the next steps as large buttons", () => {
    render(<TodayHero today={today} hour={9} />, { wrapper: MemoryRouter });
    expect(document.querySelectorAll(".tide-seabed .btn--big")).toHaveLength(2);
  });
});

describe("the count's roll-up", () => {
  const firstShown = (value: number) => {
    const shown: number[] = [];
    renderHook(() => shown.push(useRollUp(value)));
    return shown;
  };
  const motion = (reduced: boolean) =>
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("reduced-motion"), addEventListener() {}, removeEventListener() {} }));

  it("starts at 0 and then shows the count, where the browser can animate it", () => {
    motion(false);
    vi.stubGlobal("CSS", { supports: () => true });
    const shown = firstShown(18);
    expect(shown[0]).toBe(0);
    expect(shown.at(-1)).toBe(18);
  });

  it("shows the count from the start where it can't animate, or the Learner asked for less motion", () => {
    motion(false);
    vi.stubGlobal("CSS", {});
    expect(firstShown(18)[0]).toBe(18);
    motion(true);
    vi.stubGlobal("CSS", { supports: () => true });
    expect(firstShown(18)[0]).toBe(18);
  });
});

describe("MasteryByLevel", () => {
  const fill = () => parseFloat((document.querySelector(".levels-fill") as HTMLElement).style.width);

  it("draws the line along the way up to where the Learner is in the current level", () => {
    render(<MasteryByLevel levels={today.levels} />, { wrapper: MemoryRouter });
    expect(fill()).toBeCloseTo(((1 + 0.41) / 4) * 100);
  });

  it("draws it through a single level, and all the way once every level is settled", () => {
    render(<MasteryByLevel levels={[{ level: "N5", known: 50, total: 100 }]} />, { wrapper: MemoryRouter });
    expect(fill()).toBeCloseTo(50);
    cleanup();
    render(<MasteryByLevel levels={[{ level: "N5", known: 95, total: 100 }]} />, { wrapper: MemoryRouter });
    expect(fill()).toBe(100);
    expect(screen.getByText("Every level is settled.")).toBeTruthy();
  });

  it("still draws with no levels at all", () => {
    render(<MasteryByLevel levels={[]} />, { wrapper: MemoryRouter });
    expect(screen.getByText("Every level is settled.")).toBeTruthy();
  });

  it("shows every JLPT Level with its share known, and where the Learner is now", () => {
    render(<MasteryByLevel levels={today.levels} />, { wrapper: MemoryRouter });
    expect(screen.getByRole("heading", { name: "Your way up to N1" })).toBeTruthy();
    expect(screen.getByText("You're 41% through N4, and nothing is locked.")).toBeTruthy();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual(["N592% · 100 items", "N441% · 100 items", "N36%", "N2not started", "N1not started"]);
    expect(items.map((i) => i.className)).toEqual(["level done", "level now", "level next", "level far", "level farther"]);
  });

  it("makes every level a link to its own page", () => {
    render(<MasteryByLevel levels={today.levels} />, { wrapper: MemoryRouter });
    const links = within(screen.getByRole("list")).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/level/n5", "/level/n4", "/level/n3", "/level/n2", "/level/n1"]);
    expect(links[0]?.textContent).toBe("N592% · 100 items");
  });
});

describe("TodayWidget", () => {
  it("loads Today from the API and shows it", async () => {
    answer(200, today);
    render(<TodayWidget />, { wrapper: MemoryRouter });
    expect(figText(await screen.findByRole("heading", { level: 1 }))).toBe("18 reviews due");
    expect(fetch).toHaveBeenCalledWith("/api/dashboard/today", { credentials: "same-origin" });
  });

  it("asks a logged-out visitor to log in", async () => {
    answer(401, { message: "log in first" });
    render(<TodayWidget />, { wrapper: MemoryRouter });
    expect((await screen.findByRole("alert")).textContent).toBe("Log in to see your day.");
  });

  it("says so when the API fails", async () => {
    answer(500, {});
    render(<TodayWidget />, { wrapper: MemoryRouter });
    expect((await screen.findByRole("alert")).textContent).toMatch(/didn't load/);
  });

  it("says so when the request never arrives", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    render(<TodayWidget />, { wrapper: MemoryRouter });
    expect((await screen.findByRole("alert")).textContent).toMatch(/didn't load/);
  });
});

describe("register", () => {
  it("puts Today in the nav, offers the home screen its widget and gives every level its page", async () => {
    expect(slice.name).toBe("dashboard");
    expect(slice.nav).toMatchObject({ label: "Today", path: "/", place: "home" });
    const web = await slice.web!();
    expect(web.widgets?.map((w) => w.slot)).toEqual(["home"]);
    expect(web.routes?.map((r) => r.path)).toEqual(["/level/:level"]);
  });
});
