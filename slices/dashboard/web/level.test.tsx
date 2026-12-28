// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "./index.ts";

const step = (level: string, over = {}) => ({ level, total: 80, known: 0, textsRead: 0, started: false, ...over });
const levels = [step("N5", { known: 62, textsRead: 2, started: true }), step("N4", { total: 4, known: 1, textsRead: 1, started: true }), step("N3", { started: true }), step("N2", { total: 1 }), step("N1", { total: 0 })];

const shown = vi.fn();
const watching = new Set<(visible: number) => void>();
const visibleNow = (visible: number) => watching.forEach((tell) => tell(visible));
class Sight {
  tells: ((visible: number) => void)[] = [];
  constructor(readonly told: (entries: { intersectionRatio: number; target: Element }[]) => void) {}
  observe(target: Element) {
    const tell = (intersectionRatio: number) => this.told([{ intersectionRatio, target }]);
    this.tells.push(tell);
    watching.add(tell);
    tell(0);
  }
  disconnect() {
    this.tells.forEach((tell) => watching.delete(tell));
  }
}
const answer = (status: number, body?: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

beforeEach(() => {
  shown.mockClear();
  vi.stubGlobal("IntersectionObserver", Sight);
  Element.prototype.scrollIntoView = function () {
    shown(this.querySelector("h2")!.textContent);
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/level/n3">to N3</Link>
      <Routes>
        {routes.map((r) => (
          <Route key={r.path} path={r.path} element={<r.component />} />
        ))}
      </Routes>
    </MemoryRouter>,
  );

const watched = () => waitFor(() => expect(watching.size).toBe(1));
const boxes = async () => within(await screen.findByRole("list", { name: "JLPT Levels" })).getAllByRole("listitem");
const line = (box: HTMLElement) => box.querySelector("p")!.textContent;
const alert = async () => (await screen.findByRole("alert")).textContent;

describe("the way up", () => {
  it("stands on the karuta table", () => {
    expect(routes.map(({ path, look }) => [path, look])).toEqual([["/level/:level", "karuta"]]);
  });

  it("shows a box for each level, from N5 to N1, and what is done in it", async () => {
    answer(200, { levels });
    open("/level/n5");
    expect(screen.getByRole("status").textContent).toBe("Loading…");
    const all = await boxes();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your way up");
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/dashboard/levels", { credentials: "same-origin" });
    expect(all.map((box) => within(box).getByRole("heading", { level: 2 }).textContent)).toEqual(["N5", "N4", "N3", "N2", "N1"]);
    expect(all.map((box) => box.querySelector(".grab-card")!.textContent)).toEqual(["五", "四", "三", "二", "一"]);
    expect(all.map(line)).toEqual([
      "62 of 80 cards Known, 2 stories read",
      "1 of 4 cards Known, 1 story read",
      "0 of 80 cards Known, 0 stories read",
      "Not started",
      "No cards yet",
    ]);
  });

  it("fills each line by the share that is Known", async () => {
    answer(200, { levels });
    open("/level/n5");
    const lines = (await boxes()).map((box) => box.querySelector<HTMLElement>(".way-line > span")!.style.scale);
    expect(lines).toEqual(["0.775 1", "0.25 1", "0 1", "0 1", "0 1"]);
  });

  it("leads from a level to Learn and Placement for it, and nowhere from a level without cards", async () => {
    answer(200, { levels });
    open("/level/n5");
    const all = await boxes();
    const ways = (box: HTMLElement) => within(box).queryAllByRole("link").map((a) => [a.textContent, a.getAttribute("aria-label"), a.getAttribute("href")]);
    expect(ways(all[1]!)).toEqual([["Learn", "Learn N4", "/learn?level=n4"], ["Placement", "Placement N4", "/placement?level=n4"]]);
    expect(ways(all[3]!)).toHaveLength(2);
    expect(ways(all[4]!)).toEqual([]);
  });

  it("marks the level in the address and brings it into view, also when the Learner moves to another", async () => {
    answer(200, { levels });
    open("/level/n4");
    const marked = async () => (await boxes()).map((box) => box.getAttribute("aria-current"));
    expect(await marked()).toEqual([null, "true", null, null, null]);
    await watched();
    expect(shown.mock.calls).toEqual([["N4"]]);
    fireEvent.click(screen.getByRole("link", { name: "to N3" }));
    expect(await marked()).toEqual([null, null, "true", null, null]);
    expect(shown.mock.calls).toEqual([["N4"], ["N3"]]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("brings the level back each time something pushes it out of view, and leaves it alone while it is in view", async () => {
    answer(200, { levels });
    open("/level/n4");
    await watched();
    shown.mockClear();
    visibleNow(1);
    expect(shown).not.toHaveBeenCalled();
    visibleNow(0.6);
    visibleNow(0.9);
    expect(shown.mock.calls).toEqual([["N4"], ["N4"]]);
  });

  it.each(["wheel", "touchstart", "pointerdown", "keydown"])("leaves the page where the Learner put it after %s", async (act) => {
    answer(200, { levels });
    open("/level/n4");
    await watched();
    shown.mockClear();
    window.dispatchEvent(new Event(act));
    visibleNow(0.2);
    expect(shown).not.toHaveBeenCalled();
  });

  it("stops watching when the Learner goes on", async () => {
    answer(200, { levels });
    open("/level/n4");
    await watched();
    cleanup();
    expect(watching.size).toBe(0);
  });

  it("leads back to the cards", async () => {
    answer(200, { levels });
    open("/level/n5");
    await boxes();
    expect(screen.getByRole("link", { name: "Back to your cards" }).getAttribute("href")).toBe("/browse");
  });
});

describe("a way up that can't be shown", () => {
  it.each(["n9", "N4"])("says there is no level %s, without asking the server", async (slug) => {
    answer(200, { levels });
    open(`/level/${slug}`);
    expect(await alert()).toBe(`There is no level ${slug}. The levels run from N5 to N1.`);
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Back to your cards" }).getAttribute("href")).toBe("/browse");
  });

  it.each([
    ["the answer carries a field the contract does not know", 200, { levels, extra: 1 }, "Your way up didn't load. Try again in a moment."],
    ["the Learner is logged out", 401, { message: "log in first" }, "Log in to see your way up."],
    ["the API fails", 500, {}, "Your way up didn't load. Try again in a moment."],
  ])("says so when %s", async (_, status, body, told) => {
    answer(status, body);
    open("/level/n4");
    expect(await alert()).toBe(told);
  });

  it("says so when the request never arrives", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    open("/level/n4");
    expect(await alert()).toBe("Your way up didn't load. Try again in a moment.");
  });
});
