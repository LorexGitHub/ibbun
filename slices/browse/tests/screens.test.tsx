// why: @vitest-environment happy-dom gives these component tests a DOM
import { parsed } from "./parsed.ts";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudyItemId } from "@ibbun/shared";
import type { ItemPage, Tile } from "../contract.ts";
import slice from "../register.ts";
import { BrowseView, type BrowseViewProps } from "../web/BrowseView.tsx";
import { BrowseScreen, ItemScreen } from "../web/screens.tsx";

const visit = (address: string) => {
  window.history.pushState(null, "", address);
  window.dispatchEvent(new PopStateEvent("popstate"));
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});

afterEach(() => {
  cleanup();
  window.history.pushState(null, "", "/");
  vi.unstubAllGlobals();
});

const id = (n: number) => parsed(StudyItemId, `00000058-0000-7000-8000-${n.toString().padStart(12, "0")}`);
const tile = (over: Partial<Tile> = {}): Tile => ({ id: id(1), type: "grammar_point", level: "N5", label: "〜は", reading: null, meaning: "topic marker", mastery: "new", ...over });

const page: ItemPage = {
  id: id(2),
  level: "N5",
  locked: true,
  introduced: false,
  mastery: "new",
  detail: { title: "〜が", forms: [{ text: "が", register: "polite" }], formation: ["N", "が"], register: "neutral", meaning: "subject marker", japaneseExplanation: null, notes: null },
  examples: [],
  related: [],
  credits: [],
};

const serve = (answers: Record<string, [number, unknown]>) => {
  const fetch = vi.fn(async (url: string) => {
    const [status, body] = answers[url] ?? [404, {}];
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

const inRouter = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);

const view = (over: Partial<BrowseViewProps> = {}) => {
  const on = { onLevel: vi.fn(), onQuery: vi.fn() };
  inRouter(<BrowseView level="N5" query="" tiles={[tile()]} message={null} {...on} {...over} />);
  return on;
};

const rows = () => within(screen.getByRole("list")).getAllByRole("listitem");
const selected = () =>
  within(screen.getByRole("tablist", { name: "JLPT Level" }))
    .getAllByRole("tab")
    .filter((tab) => tab.getAttribute("aria-selected") === "true")
    .map((tab) => tab.textContent);

describe("the Library's list", () => {
  it("is headed Library, with the five levels as tabs and no Track tabs", () => {
    view({ level: "N4" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Library");
    expect(within(screen.getByRole("tablist", { name: "JLPT Level" })).getAllByRole("tab").map((t) => t.textContent)).toEqual(["N5", "N4", "N3", "N2", "N1"]);
    expect(selected()).toEqual(["N4"]);
    expect(screen.queryByRole("tablist", { name: "Track" })).toBeNull();
  });

  it("tells the screen which level was picked", () => {
    const on = view();
    fireEvent.click(screen.getByRole("tab", { name: "N3" }));
    expect(on.onLevel).toHaveBeenCalledWith("N3");
  });

  it("lists each Grammar Point of the level as a link to its page, with its pattern, meaning and Mastery", () => {
    view({ tiles: [tile(), tile({ id: id(2), label: "〜が", meaning: "subject marker", mastery: "learning" })] });
    expect(screen.getByRole("list", { name: "N5 Grammar Points" })).toBeTruthy();
    expect(rows().map((row) => row.textContent)).toEqual(["〜は" + "topic marker" + "New", "〜が" + "subject marker" + "Learning"]);
    expect(within(rows()[1]!).getByRole("link").getAttribute("href")).toBe(`/browse/items/${id(2)}`);
    expect(rows()[1]!.querySelector(".point-mastery")!.getAttribute("data-mastery")).toBe("learning");
  });

  it("shows no level beside a point on a level's own list", () => {
    view();
    expect(rows()[0]!.querySelector(".point-level")).toBeNull();
  });

  it("counts the points and what has been started, lightest Mastery first", () => {
    view({ tiles: [tile({ mastery: "mature" }), tile({ id: id(2), mastery: "learning" }), tile({ id: id(3), mastery: "learning" }), tile({ id: id(4) })] });
    expect(screen.getByText("4 Grammar Points at N5. 2 Learning, 1 Mature.")).toBeTruthy();
  });

  it("says a single point in the singular, and when none has been started", () => {
    view();
    expect(screen.getByText("1 Grammar Point at N5. None started yet.")).toBeTruthy();
  });

  it("says when a level has no Grammar Points yet", () => {
    view({ level: "N1", tiles: [] });
    expect(screen.getByText("No Grammar Points at N1 yet. Pick another level above.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear the search" })).toBeNull();
  });

  it("says Loading until the level arrives, and shows a load message in its place", () => {
    view({ tiles: null });
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    cleanup();
    view({ tiles: null, message: "The Library could not load this." });
    expect(screen.getByRole("status").textContent).toBe("The Library could not load this.");
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  it("keeps the list, and says why, when a message comes with it", () => {
    view({ message: "late" });
    expect(screen.getByRole("status").textContent).toBe("late");
    expect(rows()).toHaveLength(1);
  });
});

describe("searching the Library", () => {
  it("hands on what is typed", () => {
    const on = view();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value: "ている" } });
    expect(on.onQuery).toHaveBeenCalledWith("ている");
  });

  it("lists the results across levels, each with its level, and drops the level tabs", () => {
    view({ query: "marker", tiles: [tile(), tile({ id: id(2), level: null, label: "〜が", mastery: "young" })] });
    expect(screen.queryByRole("tablist", { name: "JLPT Level" })).toBeNull();
    expect(screen.getByRole("list", { name: "Search results" })).toBeTruthy();
    expect(rows().map((row) => row.querySelector(".point-level")!.textContent)).toEqual(["N5", "Unlevelled"]);
    expect(screen.getByText('2 Grammar Points match "marker".')).toBeTruthy();
  });

  it("counts one result in the singular, and names what was typed without its blanks", () => {
    view({ query: " marker ", tiles: [tile()] });
    expect(screen.getByText('1 Grammar Point match "marker".')).toBeTruthy();
  });

  it("names what was typed when nothing matches, and clears it with one button", () => {
    const on = view({ query: " zzzz ", tiles: [] });
    expect(screen.getByText(/No Grammar Point matches "zzzz"\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear the search" }));
    expect(on.onQuery).toHaveBeenCalledWith("");
  });

  it("treats a blank search as no search", () => {
    view({ query: "   " });
    expect(screen.getByRole("tablist", { name: "JLPT Level" })).toBeTruthy();
    expect(screen.getByRole("list", { name: "N5 Grammar Points" })).toBeTruthy();
  });
});

describe("the Library on the sea", () => {
  it("reads in the sky, over still water at one fixed tide", () => {
    view();
    const stage = document.querySelector(".tide-screen") as HTMLElement;
    expect(stage.style.getPropertyValue("--tide-low")).toBe("0.2");
    expect(stage.style.getPropertyValue("--tide-high")).toBe("0.2");
    expect(stage.querySelector(".tide-sky")!.contains(screen.getByRole("searchbox", { name: "Search" }))).toBe(true);
  });
});

describe("BrowseScreen", () => {
  const answers = {
    "/api/browse/levels/N5": [200, { level: "N5", items: [tile(), tile({ id: id(2), label: "〜が", meaning: "subject marker", mastery: "learning" })] }],
    "/api/browse/levels/N4": [200, { level: "N4", items: [tile({ id: id(5), label: "〜ている", level: "N4" })] }],
    "/api/browse/levels/N3": [200, { level: "N3", items: [tile({ id: id(7), label: "〜ながら", level: "N3" })] }],
    "/api/browse/search?q=marker": [200, { query: "marker", items: [tile(), tile({ id: id(2), label: "〜が", mastery: "learning" })] }],
    [`/api/browse/search?q=${encodeURIComponent("て る")}`]: [200, { query: "て る", items: [tile({ id: id(8), label: "〜てる" })] }],
  } satisfies Record<string, [number, unknown]>;

  const browse = () => inRouter(<BrowseScreen />);
  const search = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value } });

  it("shows the N5 Grammar Points first, then another level when it is picked", async () => {
    const fetch = serve(answers);
    browse();
    await screen.findByRole("link", { name: /^〜は/ });
    expect(fetch).toHaveBeenCalledWith("/api/browse/levels/N5");
    expect(selected()).toEqual(["N5"]);
    expect(rows()).toHaveLength(2);

    fireEvent.click(screen.getByRole("tab", { name: "N4" }));
    expect(screen.getByText("Loading…")).toBeTruthy();
    await screen.findByRole("link", { name: /^〜ている/ });
    expect(screen.queryByRole("link", { name: /^〜は/ })).toBeNull();
  });

  it("starts at the level in the address, and follows the level filter when it moves", async () => {
    serve(answers);
    visit("/browse?level=n3");
    browse();
    await screen.findByRole("link", { name: /^〜ながら/ });
    expect(selected()).toEqual(["N3"]);

    act(() => visit("/browse?level=n4"));
    await screen.findByRole("link", { name: /^〜ている/ });
    expect(selected()).toEqual(["N4"]);
  });

  it("asks the server to search what is typed, trimmed and encoded, and lists what it finds", async () => {
    const fetch = serve(answers);
    browse();
    await screen.findByRole("link", { name: /^〜は/ });
    search("  marker ");
    await screen.findByRole("list", { name: "Search results" });
    expect(fetch).toHaveBeenCalledWith("/api/browse/search?q=marker");
    expect(rows()).toHaveLength(2);

    search("て る");
    await screen.findByRole("link", { name: /^〜てる/ });
    expect(fetch).toHaveBeenCalledWith(`/api/browse/search?q=${encodeURIComponent("て る")}`);
  });

  it("goes back to the level when the search is cleared", async () => {
    serve({ ...answers, "/api/browse/search?q=zzzz": [200, { query: "zzzz", items: [] }] });
    browse();
    await screen.findByRole("link", { name: /^〜は/ });
    search("zzzz");
    fireEvent.click(await screen.findByRole("button", { name: "Clear the search" }));
    await screen.findByRole("link", { name: /^〜は/ });
    expect((screen.getByRole("searchbox", { name: "Search" }) as HTMLInputElement).value).toBe("");
    expect(selected()).toEqual(["N5"]);
  });

  it("asks a logged-out Learner to log in", async () => {
    serve({ "/api/browse/levels/N5": [401, {}] });
    browse();
    expect((await screen.findByRole("status")).textContent).toBe("Log in to open the Library.");
  });

  it("says the Library could not load for any other failure", async () => {
    serve({ "/api/browse/levels/N5": [500, {}] });
    browse();
    expect((await screen.findByRole("status")).textContent).toBe("The Library could not load this.");
  });
});

describe("ItemScreen", () => {
  const itemAt = (itemId: string) =>
    render(
      <MemoryRouter initialEntries={[`/browse/items/${itemId}`]}>
        <Routes>
          <Route path="/browse/items/:id" element={<ItemScreen />} />
        </Routes>
      </MemoryRouter>,
    );

  it("shows the page with its Locked badge, Mastery and Learn now", async () => {
    serve({ [`/api/browse/items/${id(2)}`]: [200, page] });
    itemAt(id(2));
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("〜が");
    expect(screen.getByText("Locked")).toBeTruthy();
    expect(screen.getByText("New")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Learn now" }).getAttribute("href")).toBe(`/learn?now=${id(2)}`);
  });

  it("links back to the Library", async () => {
    serve({ [`/api/browse/items/${id(2)}`]: [200, page] });
    itemAt(id(2));
    expect((await screen.findByRole("link", { name: "Library" })).getAttribute("href")).toBe("/browse");
  });

  it("keeps the Grammar Point it was last asked for when an earlier answer arrives late", async () => {
    const late: ((answer: Response) => void)[] = [];
    const json = (body: unknown) => new Response(JSON.stringify(body));
    vi.stubGlobal("fetch", vi.fn((url: string) => (url.endsWith(id(9)) ? new Promise<Response>((answer) => late.push(answer)) : Promise.resolve(json(page)))));
    render(
      <MemoryRouter initialEntries={[`/browse/items/${id(9)}`]}>
        <Link to={`/browse/items/${id(2)}`}>next</Link>
        <Routes>
          <Route path="/browse/items/:id" element={<ItemScreen />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("link", { name: "next" }));
    await screen.findByRole("heading", { level: 1 });
    await act(async () => {
      late[0]!(json({ ...page, id: id(9), detail: { ...page.detail, title: "〜も" } }));
      await new Promise((settled) => setTimeout(settled, 20));
    });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("〜が");
  });

  it("says when there is no such Grammar Point", async () => {
    serve({});
    itemAt(id(3));
    expect((await screen.findByRole("status")).textContent).toBe("There is no such Grammar Point.");
  });

  it("says there is no such Grammar Point for a malformed id, without asking the server", async () => {
    serve({});
    itemAt("not-an-id");
    expect((await screen.findByRole("status")).textContent).toBe("There is no such Grammar Point.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says the Library could not load when the page comes back with an unknown field", async () => {
    serve({ [`/api/browse/items/${id(2)}`]: [200, { ...page, surprise: true }] });
    itemAt(id(2));
    expect((await screen.findByRole("status")).textContent).toBe("The Library could not load this.");
  });

  it("says the Library could not load when the network fails", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    itemAt(id(2));
    expect((await screen.findByRole("status")).textContent).toBe("The Library could not load this.");
  });

  it("asks a logged-out Learner to log in", async () => {
    serve({ [`/api/browse/items/${id(3)}`]: [401, {}] });
    itemAt(id(3));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Log in to open the Library."));
  });
});

describe("register", () => {
  it("adds the Library to the nav, for Grammar Points, and mounts its routes", async () => {
    expect(slice.nav).toMatchObject({ label: "Library", path: "/browse", place: "library", blurb: "Look up any Grammar Point." });
    const web = await slice.web!();
    expect(web.routes?.map((r) => r.path)).toEqual(["/browse", "/browse/items/:id"]);
  });
});
