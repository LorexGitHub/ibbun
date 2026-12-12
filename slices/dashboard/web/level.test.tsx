// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Screen } from "@ibbun/ui";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LevelPage } from "../contract.ts";
import { routes } from "./index.ts";
import { LevelView } from "./level.tsx";

vi.mock("@ibbun/ui", async (original) => {
  const ui = await original<typeof import("@ibbun/ui")>();
  return { ...ui, Screen: vi.fn(ui.Screen) };
});

const water = () => vi.mocked(Screen).mock.lastCall![0].water;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const n4: LevelPage = {
  level: "N4",
  grammarPoint: { total: 80, known: 12 },
  due: 3,
  textsRead: 2,
};

const answer = (status: number, body?: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/level/n5">to N5</Link>
      <Routes>
        {routes.map((r) => (
          <Route key={r.path} path={r.path} element={<r.component />} />
        ))}
        <Route path="/" element={<p>Today</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("LevelView", () => {
  it("shows the level's name large, one Grammar track and the texts read", () => {
    render(<LevelView page={n4} />, { wrapper: MemoryRouter });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("N4");
    const rows = within(screen.getByRole("list", { name: "Progress" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual(["Grammar12 of 80 Known · 15%", "Texts2 read"]);
    expect((rows[0]!.querySelector(".level-bar span") as HTMLElement).style.width).toBe("15%");
    expect(rows[1]!.querySelector(".level-bar")).toBeNull();
  });

  it("says where to look when the level has no Grammar Point yet, and counts one text in the singular", () => {
    render(<LevelView page={{ ...n4, grammarPoint: { total: 0, known: 0 }, textsRead: 1 }} />, { wrapper: MemoryRouter });
    const rows = within(screen.getByRole("list", { name: "Progress" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual(["GrammarNone at N4 yet · Look in the Library", "Texts1 read"]);
    expect(within(rows[0]!).getByRole("link", { name: "Look in the Library" }).getAttribute("href")).toBe("/browse");
  });

  it("lists the four doors with what waits behind each", () => {
    render(<LevelView page={n4} />, { wrapper: MemoryRouter });
    const doors = within(screen.getByRole("navigation", { name: "Doors at N4" })).getAllByRole("link");
    expect(doors.map((d) => d.getAttribute("href"))).toEqual(["/reviews?level=n4", "/learn?level=n4", "/reading?level=n4", "/placement?level=n4"]);
    expect(doors[0]?.textContent).toBe("復Reviews3 due");
  });

  it("puts the first door in the seabed as the one big button", () => {
    render(<LevelView page={n4} />, { wrapper: MemoryRouter });
    const seabed = render(<>{vi.mocked(Screen).mock.lastCall![0].seabed}</>, { wrapper: MemoryRouter });
    const button = within(seabed.container).getByRole("link");
    expect(button.getAttribute("href")).toBe("/reviews?level=n4");
    expect(button.className).toBe("btn btn--primary btn--big");
  });
});

describe("LevelView's sea", () => {
  it("measures this level's Grammar Points due on the same 0 to 30 gauge as Today", () => {
    render(<LevelView page={{ ...n4, due: 6 }} />, { wrapper: MemoryRouter });
    expect(water()).toMatchObject({ low: 0.36, high: 0.66, at: 0.2 });
  });

  it("rests at low tide when none is due here, and stops rising above 30 while showing the real count", () => {
    render(<LevelView page={{ ...n4, due: 0 }} />, { wrapper: MemoryRouter });
    expect(water()).toMatchObject({ at: 0 });
    cleanup();
    render(<LevelView page={{ ...n4, due: 44 }} />, { wrapper: MemoryRouter });
    expect(water()).toMatchObject({ at: 1 });
    expect(screen.getAllByText("44").length).toBeGreaterThan(0);
  });
});

describe("LevelScreen", () => {
  it("loads the level in the address from the API", async () => {
    answer(200, n4);
    open("/level/n4");
    expect(screen.getByRole("status").textContent).toBe("Loading N4…");
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("N4");
    expect(fetch).toHaveBeenCalledWith("/api/dashboard/levels/N4", { credentials: "same-origin" });
  });

  it("loads the other level when the Learner moves to it", async () => {
    answer(200, n4);
    open("/level/n4");
    await screen.findByRole("heading", { level: 1 });
    answer(200, { ...n4, level: "N5" });
    fireEvent.click(screen.getByRole("link", { name: "to N5" }));
    expect(screen.getByRole("status").textContent).toBe("Loading N5…");
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("N5");
    expect(fetch).toHaveBeenCalledWith("/api/dashboard/levels/N5", { credentials: "same-origin" });
  });

  it("says a level does not exist, and offers the way back to Today", async () => {
    answer(404, { message: "unknown JLPT Level" });
    open("/level/n9");
    expect(fetch).not.toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toBe("There is no level n9. The levels run from N5 to N1.");
    expect(screen.getByRole("link", { name: "Back to Today" }).getAttribute("href")).toBe("/");
  });

  it("does not repair the case of a level's address", async () => {
    answer(200, n4);
    open("/level/N4");
    expect((await screen.findByRole("alert")).textContent).toBe("There is no level N4. The levels run from N5 to N1.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails the page when the answer carries a field the contract does not know", async () => {
    answer(200, { ...n4, extra: 1 });
    open("/level/n4");
    expect((await screen.findByRole("alert")).textContent).toBe("N4 didn't load. Try again in a moment.");
  });

  it("asks a logged-out visitor to log in", async () => {
    answer(401, { message: "log in first" });
    open("/level/n4");
    expect((await screen.findByRole("alert")).textContent).toBe("Log in to see N4.");
  });

  it("says so when the API fails or the request never arrives", async () => {
    answer(500, {});
    open("/level/n4");
    expect((await screen.findByRole("alert")).textContent).toBe("N4 didn't load. Try again in a moment.");
    cleanup();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    open("/level/n4");
    expect((await screen.findByRole("alert")).textContent).toBe("N4 didn't load. Try again in a moment.");
  });
});
